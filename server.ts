import express from "express";
import { createServer } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { createServer as createViteServer } from "vite";
import path from "path";
import webpush from "web-push";
import { initializeApp } from 'firebase/app';
import { getFirestore, initializeFirestore, collection, onSnapshot, query, orderBy, limit, getDocs, getDoc, doc, deleteDoc, collectionGroup } from 'firebase/firestore';
import firebaseConfig from './firebase-applet-config.json';

// Initialize Firebase
const firebaseApp = initializeApp(firebaseConfig);
const db = initializeFirestore(firebaseApp, {
  experimentalForceLongPolling: true,
}, firebaseConfig.firestoreDatabaseId || '(default)');

// VAPID keys setup
const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY || "BHwf0qwCr4cxdo8rw9pdfxroMo1PXXeWaC6jra_NotJCyRGWCSK3ZQLxf35odRw_HWBGhYmLH0kJgWTxjnymYJE";
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || "TzN_g9zGI7tO3oA-W22f7t86cM1xTBI_ukGLLdXyqrY";

webpush.setVapidDetails(
  process.env.VAPID_SUBJECT || "mailto:example@yourdomain.com",
  VAPID_PUBLIC_KEY,
  VAPID_PRIVATE_KEY
);

const app = express();
const server = createServer(app);
const PORT = process.env.PORT || 3000;

app.use(express.json());

// API Routes
app.get("/api/vapid-public-key", (req, res) => {
  res.json({ publicKey: VAPID_PUBLIC_KEY });
});

// Vite middleware for development
async function setupVite() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }
}

setupVite();

// Only start the server if we are not on Vercel
if (process.env.VERCEL !== '1') {
  const wss = new WebSocketServer({ server });
  
  wss.on("connection", (ws) => {
    ws.on("message", async (message) => {
      const data = JSON.parse(message.toString());
      if (['OFFER', 'ANSWER', 'ICE_CANDIDATE', 'CALL_INITIATED', 'CALL_REJECTED', 'CALL_ENDED'].includes(data.type)) {
        wss.clients.forEach((client) => {
          if (client !== ws && client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify(data));
          }
        });

        // Send push notification for incoming call
        if (data.type === 'CALL_INITIATED') {
          const members = data.members || [];
          const subsSnapshot = await getDocs(collection(db, 'subscriptions'));
          subsSnapshot.forEach(subDoc => {
            const subData = subDoc.data();
            // Only notify members who are NOT the sender
            if (members.includes(subData.userId) && subData.userId !== data.fromUid) {
              const payload = JSON.stringify({
                title: `Incoming Video Call`,
                body: `from ${data.from}`,
                type: 'CALL',
                data: { url: '/' }
              });
              webpush.sendNotification(subData as any, payload).catch(err => {
                if (err.statusCode === 410 || err.statusCode === 404) {
                  deleteDoc(doc(db, 'subscriptions', subDoc.id));
                }
              });
            }
          });
        }
      }
    });
  });

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });

  // Firestore listener for ALL messages across ALL chats for Push Notifications
  const messagesQuery = query(collectionGroup(db, 'messages'), orderBy('timestamp', 'desc'), limit(1));
  onSnapshot(messagesQuery, async (snapshot) => {
    snapshot.docChanges().forEach(async (change) => {
      if (change.type === 'added') {
        const msgData = change.doc.data();
        const now = Date.now();
        const msgTime = msgData.timestamp?.toMillis ? msgData.timestamp.toMillis() : new Date(msgData.timestamp).getTime();
        
        // Only notify for messages sent in the last 10 seconds (to avoid old message notifications)
        if (now - msgTime < 10000) {
          try {
            const chatDoc = await getDoc(doc(db, 'chats', msgData.chatId));
            if (chatDoc.exists()) {
              const chatData = chatDoc.data();
              const members = chatData.members || [];
              
              const subsSnapshot = await getDocs(collection(db, 'subscriptions'));
              subsSnapshot.forEach(subDoc => {
                const subData = subDoc.data();
                // Only notify members who are NOT the sender
                if (members.includes(subData.userId) && subData.userId !== msgData.senderUid) {
                  const payload = JSON.stringify({
                    title: `New message from ${msgData.sender}`,
                    body: msgData.sticker ? "Sent a sticker" : (msgData.fileUrl ? "Sent a file" : msgData.text),
                    type: 'MESSAGE',
                    data: { url: '/' }
                  });
                  webpush.sendNotification(subData as any, payload).catch(err => {
                    if (err.statusCode === 410 || err.statusCode === 404) {
                      deleteDoc(doc(db, 'subscriptions', subDoc.id));
                    }
                  });
                }
              });
            }
          } catch (err) {
            console.error('Error sending message notification:', err);
          }
        }
      }
    });
  }, (err) => console.error('Push notification listener error:', err));
}

export default app;
