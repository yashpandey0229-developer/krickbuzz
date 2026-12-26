const webPush = require('web-push');
const config = require('./config');
const { getDb } = require('./db');

let vapidKeys = null;
let initialized = false;

function initPush() {
  if (initialized) return vapidKeys;
  initialized = true;
  if (config.vapidPublicKey && config.vapidPrivateKey) {
    vapidKeys = {
      publicKey: config.vapidPublicKey,
      privateKey: config.vapidPrivateKey,
    };
  } else {
    vapidKeys = webPush.generateVAPIDKeys();
  }
  webPush.setVapidDetails(config.vapidSubject, vapidKeys.publicKey, vapidKeys.privateKey);
  return vapidKeys;
}

function getPublicKey() {
  return initPush().publicKey;
}

function saveSubscription(subscription, userId = null) {
  if (!subscription || !subscription.endpoint || !subscription.keys) {
    throw new Error('Invalid push subscription payload');
  }
  const db = getDb();
  db.prepare(
    `
    INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(endpoint) DO UPDATE SET
      user_id = excluded.user_id,
      p256dh = excluded.p256dh,
      auth = excluded.auth
  `
  ).run(userId, subscription.endpoint, subscription.keys.p256dh, subscription.keys.auth);
}

async function notifyWicket(match, ball, scorecard) {
  try {
    initPush();
    const db = getDb();
    const subs = db.prepare('SELECT * FROM push_subscriptions').all();
    if (subs.length === 0) return;

    const payload = JSON.stringify({
      title: `WICKET! ${match.team_a} vs ${match.team_b}`,
      body: `${ball.batter} dismissed by ${ball.bowler}! Score: ${scorecard.runs}/${scorecard.wickets} (${scorecard.overs} ov)`,
      url: `/?match=${match.id}`,
      tag: `wicket-${match.id}-${ball.seq}`,
    });

    await Promise.allSettled(
      subs.map(async (sub) => {
        try {
          await webPush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            payload
          );
        } catch (err) {
          if (err.statusCode === 404 || err.statusCode === 410) {
            db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').run(sub.endpoint);
          }
        }
      })
    );
  } catch {
    // Push notifications must never interrupt the live match feed
  }
}

module.exports = {
  initPush,
  getPublicKey,
  saveSubscription,
  notifyWicket,
};
