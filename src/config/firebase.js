const admin = require('firebase-admin');
const { getMessaging } = require('firebase-admin/messaging');
const { getAuth } = require('firebase-admin/auth');

let firebaseApp = null;
let messaging = null;
let auth = null;

try {
  const serviceAccount = require('./serviceAccountKey.json');

  firebaseApp = admin.initializeApp({
    credential: admin.cert(serviceAccount)
  });

  messaging = getMessaging(firebaseApp);
  auth = getAuth(firebaseApp);
  console.log('Firebase Admin SDK initialized successfully (Auth & Messaging ready).');
} catch (error) {
  console.error('Failed to initialize Firebase Admin SDK:', error.message);
}

const verifyFirebaseToken = async (idToken) => {
  if (!idToken || !auth) {
    throw new Error('Firebase Auth is not initialized or idToken missing.');
  }
  return await auth.verifyIdToken(idToken);
};

const sendPushNotification = async (fcmToken, { title, body, data = {} }) => {
  if (!fcmToken || !messaging) {
    return null;
  }

  // Firebase FCM data payload requires all values to be strings
  const stringData = {};
  for (const [key, val] of Object.entries(data)) {
    if (val !== undefined && val !== null) {
      stringData[key] = String(val);
    }
  }

  const message = {
    token: fcmToken,
    notification: {
      title,
      body
    },
    ...(Object.keys(stringData).length > 0 && { data: stringData })
  };

  try {
    const response = await messaging.send(message);
    console.log(`FCM push sent successfully: ${response}`);
    return response;
  } catch (error) {
    console.warn(`FCM push skipped/failed for token: ${error.message}`);
    return null;
  }
};

module.exports = {
  admin,
  messaging,
  auth,
  verifyFirebaseToken,
  sendPushNotification
};

