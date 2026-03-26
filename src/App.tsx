import React, { useState, useEffect, useRef } from 'react';
import { MessageSquare, Users, UserPlus, Send, Search, Plus, Hash, User, Video, VideoOff, Camera, Image, Phone, PhoneOff, X, Trash2, Bell, BellOff, Smile, Sticker, LogOut, LogIn, Mic, MicOff, MoreVertical, Shield, UserMinus, ArrowLeft } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  auth, db, storage, googleProvider, signInWithPopup, onAuthStateChanged, updateProfile,
  collection, doc, setDoc, getDoc, getDocs, query, where, onSnapshot, 
  addDoc, updateDoc, deleteDoc, serverTimestamp, Timestamp, orderBy, limit, arrayUnion, arrayRemove,
  handleFirestoreError, OperationType, FirebaseUser
} from './firebase';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';

interface Contact {
  id: string;
  name: string;
  number: string;
  chatId: string;
}

interface Group {
  id: string;
  name: string;
  members: string[];
  admins: string[];
  pendingInvites?: string[];
  icon?: string;
  createdBy: string;
  updatedAt: any;
}

interface GroupInvite {
  id: string;
  groupId: string;
  groupName: string;
  invitedBy: string;
  invitedByUid: string;
  targetUid: string;
  status: 'pending' | 'accepted' | 'declined';
  timestamp: any;
}

interface Message {
  id: string;
  chatId: string;
  sender: string;
  senderUid: string;
  text?: string;
  sticker?: string;
  fileUrl?: string;
  fileName?: string;
  fileType?: string;
  voiceUrl?: string;
  reactions?: Record<string, string[]>;
  deletedFor?: string[];
  isDeletedForEveryone?: boolean;
  timestamp: any;
}

interface Status {
  id: string;
  userId: string;
  userName: string;
  userPhoto: string;
  imageUrl?: string;
  text?: string;
  timestamp: any;
}

export default function App() {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [activeChat, setActiveChat] = useState<{ id: string; name: string; type: 'contact' | 'group' } | null>(null);
  const [newMessage, setNewMessage] = useState('');
  const [showAddContact, setShowAddContact] = useState(false);
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [showAddToCallModal, setShowAddToCallModal] = useState(false);
  const [showInviteMemberModal, setShowInviteMemberModal] = useState(false);
  const [showProfileSettings, setShowProfileSettings] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [mediaRecorder, setMediaRecorder] = useState<MediaRecorder | null>(null);
  const [audioChunks, setAudioChunks] = useState<Blob[]>([]);
  const [profileName, setProfileName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profilePhoto, setProfilePhoto] = useState('');
  const [isUpdatingProfile, setIsUpdatingProfile] = useState(false);
  const [newContactName, setNewContactName] = useState('');
  const [newContactNumber, setNewContactNumber] = useState('');
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [userSearchResults, setUserSearchResults] = useState<any[]>([]);
  const [isSearchingUsers, setIsSearchingUsers] = useState(false);
  const [contactError, setContactError] = useState('');
  const [newGroupName, setNewGroupName] = useState('');
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [notificationStatus, setNotificationStatus] = useState<NotificationPermission>(Notification.permission);
  const [showStickers, setShowStickers] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [showReactions, setShowReactions] = useState<string | null>(null);
  const [showGiphy, setShowGiphy] = useState(false);
  const [giphySearch, setGiphySearch] = useState('');
  const [giphyResults, setGiphyResults] = useState<any[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [statuses, setStatuses] = useState<Status[]>([]);
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [statusText, setStatusText] = useState('');
  const [statusImageUrl, setStatusImageUrl] = useState('');
  const [activeTab, setActiveTab] = useState<'chats' | 'profile'>('chats');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [showGroupSettings, setShowGroupSettings] = useState(false);
  const [showCamera, setShowCamera] = useState(false);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [isVoiceCall, setIsVoiceCall] = useState(false);
  const [stickerSearch, setStickerSearch] = useState('');
  const [stickerResults, setStickerResults] = useState<any[]>([]);
  const [isSearchingStickers, setIsSearchingStickers] = useState(false);
  const [isSearchingGiphy, setIsSearchingGiphy] = useState(false);
  const [groupInvites, setGroupInvites] = useState<GroupInvite[]>([]);
  const [showInvitesModal, setShowInvitesModal] = useState(false);
  const [isCallingGroup, setIsCallingGroup] = useState(false);
  const [groupCallMembers, setGroupCallMembers] = useState<string[]>([]);
  const [showDirectCallModal, setShowDirectCallModal] = useState(false);
  const [directCallNumber, setDirectCallNumber] = useState('');
  
  const [confirmModal, setConfirmModal] = useState<{
    show: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  }>({
    show: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });
  
  // Video Call State
  const [isCalling, setIsCalling] = useState(false);
  const [incomingCall, setIncomingCall] = useState<{ from: string; offer: any; chatId?: string; chatName?: string } | null>(null);
  const [callActive, setCallActive] = useState(false);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const peerConnection = useRef<RTCPeerConnection | null>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const ringerRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    ringerRef.current = new Audio('https://assets.mixkit.co/active_storage/sfx/1359/1359-preview.mp3');
    ringerRef.current.loop = true;
    ringerRef.current.volume = 1.0;

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').then(reg => {
        console.log('Service Worker registered', reg);
      }).catch(err => {
        console.error('Service Worker registration failed', err);
      });
    }
    
    if (Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }, []);

  useEffect(() => {
    if (isUploading) {
      const timer = setTimeout(() => {
        setIsUploading(false);
      }, 30000); // 30 seconds safety timeout
      return () => clearTimeout(timer);
    }
  }, [isUploading]);

  useEffect(() => {
    if (!user) return;
    
    // Listen for new messages across all chats to notify
    const chatsQuery = query(collection(db, 'chats'), where('members', 'array-contains', user.uid));
    const unsub = onSnapshot(chatsQuery, (snapshot) => {
      snapshot.docChanges().forEach((change) => {
        if (change.type === 'modified') {
          const chatData = change.doc.data();
          // If last message was not by us and it's fresh
          if (chatData.lastSenderUid && chatData.lastSenderUid !== user.uid) {
            const now = Date.now();
            const updatedAt = chatData.updatedAt?.toMillis() || 0;
            if (now - updatedAt < 5000) { // Within last 5 seconds
              if (Notification.permission === 'granted' && document.hidden) {
                new Notification(`New message from ${chatData.name || 'someone'}`, {
                  body: chatData.lastMessage || 'Sent a message',
                  icon: '/icon.png'
                });
              }
            }
          }
        }
      });
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, 'chats');
    });
    return () => unsub();
  }, [user]);

  useEffect(() => {
    if (incomingCall && !callActive) {
      ringerRef.current?.play().catch(e => console.error('Ringer play error', e));
    } else {
      ringerRef.current?.pause();
      if (ringerRef.current) ringerRef.current.currentTime = 0;
    }
  }, [incomingCall, callActive]);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const ringtoneRef = useRef<HTMLAudioElement | null>(null);
  const messageSoundRef = useRef<HTMLAudioElement | null>(null);

  const servers = {
    iceServers: [
      { urls: ['stun:stun1.l.google.com:19302', 'stun:stun2.l.google.com:19302'] }
    ]
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setUser(user);
      setIsAuthReady(true);
      if (user) {
        // Save user profile
        setDoc(doc(db, 'users', user.uid), {
          uid: user.uid,
          name: user.displayName || 'Anonymous',
          email: user.email,
          photoUrl: user.photoURL,
          phoneNumber: user.phoneNumber || '', // Add phone number if available
          updatedAt: serverTimestamp()
        }, { merge: true });
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, 'invites'), where('targetUid', '==', user.uid), where('status', '==', 'pending'));
    const unsub = onSnapshot(q, (snapshot) => {
      const results = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as GroupInvite[];
      setGroupInvites(results);
    });
    return () => unsub();
  }, [user]);

  useEffect(() => {
    if (!user) return;

    // Listen to contacts
    const qContacts = query(collection(db, 'users', user.uid, 'contacts'));
    const unsubContacts = onSnapshot(qContacts, (snapshot) => {
      setContacts(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Contact)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, `users/${user.uid}/contacts`));

    // Listen to groups
    const qGroups = user.email === 'mamta.bisht09@gmail.com'
      ? query(collection(db, 'chats'), where('type', '==', 'group'))
      : query(collection(db, 'chats'), where('type', '==', 'group'), where('members', 'array-contains', user.uid));
    const unsubGroups = onSnapshot(qGroups, (snapshot) => {
      setGroups(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Group)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'chats'));

    // Listen to statuses
    const qStatuses = query(collection(db, 'statuses'), orderBy('timestamp', 'desc'), limit(50));
    const unsubStatuses = onSnapshot(qStatuses, (snapshot) => {
      setStatuses(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Status)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'statuses'));

    // Listen to own profile
    const unsubProfile = onSnapshot(doc(db, 'users', user.uid), (doc) => {
      if (doc.exists()) {
        const data = doc.data();
        setProfileName(data.name || '');
        setProfilePhoto(data.photoUrl || '');
        setProfilePhone(data.phoneNumber || '');
      }
    });

    setupWebSocket();
    requestNotificationPermission();

    // Initialize sounds
    ringtoneRef.current = new Audio('https://assets.mixkit.co/active_storage/sfx/1359/1359-preview.mp3'); // Ringtone
    ringtoneRef.current.loop = true;
    ringtoneRef.current.volume = 1.0;
    messageSoundRef.current = new Audio('https://assets.mixkit.co/active_storage/sfx/2358/2358-preview.mp3'); // Message sound
    messageSoundRef.current.volume = 1.0;

    return () => {
      unsubContacts();
      unsubGroups();
      unsubStatuses();
      unsubProfile();
      if (socketRef.current) socketRef.current.close();
    };
  }, [user]);

  useEffect(() => {
    if (activeChat && user) {
      const qMessages = query(collection(db, 'chats', activeChat.id, 'messages'), orderBy('timestamp', 'asc'));
      const unsubMessages = onSnapshot(qMessages, (snapshot) => {
        const newMessages = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Message));
        
        // Play sound for new incoming messages
        if (messages.length > 0 && newMessages.length > messages.length) {
          const lastMsg = newMessages[newMessages.length - 1];
          if (lastMsg.senderUid !== user.uid) {
            messageSoundRef.current?.play().catch(() => {});
          }
        }
        
        setMessages(newMessages);
      }, (err) => handleFirestoreError(err, OperationType.LIST, `chats/${activeChat.id}/messages`));
      return () => unsubMessages();
    }
  }, [activeChat, user]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const login = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: any) {
      console.error('Login failed', err);
      if (err.code === 'auth/popup-closed-by-user') {
        setAuthError('The login window was closed before completion. Please try again.');
      } else if (err.code === 'auth/cancelled-popup-request') {
        setAuthError('Another login request was initiated. Please wait.');
      } else if (err.code === 'auth/popup-blocked') {
        setAuthError('The login popup was blocked by your browser. Please allow popups for this site.');
      } else {
        setAuthError('An unexpected error occurred during login. Please try again.');
      }
    }
  };

  const logout = () => auth.signOut();

  const requestNotificationPermission = async () => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
    try {
      const permission = await Notification.requestPermission();
      setNotificationStatus(permission);
      if (permission === 'granted') {
        const registration = await navigator.serviceWorker.register('/sw.js');
        subscribeUser(registration);
      }
    } catch (err) {
      console.error('Notification permission error', err);
    }
  };

  const subscribeUser = async (registration: ServiceWorkerRegistration) => {
    if (!user) return;
    try {
      const response = await fetch('/api/vapid-public-key');
      const { publicKey } = await response.json();
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey)
      });
      
      // Store subscription in Firestore
      const subJSON = subscription.toJSON();
      await setDoc(doc(db, 'subscriptions', user.uid), {
        ...subJSON,
        userId: user.uid,
        updatedAt: serverTimestamp()
      });
    } catch (err) {
      console.error('Subscription error', err);
    }
  };

  const urlBase64ToUint8Array = (base64String: string) => {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding).replace(/\-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
    return outputArray;
  };

  useEffect(() => {
    if (incomingCall) {
      ringtoneRef.current?.play().catch(() => {});
    } else {
      ringtoneRef.current?.pause();
      if (ringtoneRef.current) ringtoneRef.current.currentTime = 0;
    }
  }, [incomingCall]);

  useEffect(() => {
    let interval: any;
    if (isRecording) {
      interval = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);
    } else {
      clearInterval(interval);
    }
    return () => clearInterval(interval);
  }, [isRecording]);

  useEffect(() => {
    if (user) {
      setProfileName(user.displayName || '');
      setProfilePhoto(user.photoURL || '');
    }
  }, [user]);

  const setupWebSocket = () => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const socket = new WebSocket(`${protocol}//${window.location.host}`);
    
    socket.onmessage = async (event) => {
      const data = JSON.parse(event.data);
      if (data.type === 'CALL_INITIATED') {
        // Only show call if it's for this user (private) or a group they are in
        if (data.fromUid !== user.uid) {
          // For simplicity, we show the call. In a real app, we'd check if user is in data.chatId
          setIncomingCall({ from: data.from, offer: data.offer, chatId: data.chatId, chatName: data.chatName });
        }
      } else if (data.type === 'OFFER') {
        handleOffer(data.offer);
      } else if (data.type === 'ANSWER') {
        handleAnswer(data.answer);
      } else if (data.type === 'ICE_CANDIDATE') {
        handleIceCandidate(data.candidate);
      } else if (data.type === 'CALL_REJECTED') {
        endCall();
      } else if (data.type === 'CALL_ENDED') {
        endCall();
      }
    };

    socketRef.current = socket;
  };

  const switchCamera = async () => {
    if (!localStream) return;
    const newFacingMode = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(newFacingMode);
    
    try {
      const newStream = await navigator.mediaDevices.getUserMedia({ 
        video: { facingMode: newFacingMode }, 
        audio: true 
      });
      
      const videoTrack = newStream.getVideoTracks()[0];
      const sender = peerConnection.current?.getSenders().find(s => s.track?.kind === 'video');
      if (sender) {
        sender.replaceTrack(videoTrack);
      }
      
      localStream.getTracks().forEach(track => track.stop());
      setLocalStream(newStream);
      if (localVideoRef.current) localVideoRef.current.srcObject = newStream;
    } catch (err: any) {
      console.error('Error switching camera', err);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        alert('Camera/Microphone permission denied. If you are using the app inside a preview, please try opening it in a new tab using the button at the top right.');
      }
    }
  };

  const startCall = async (isVoiceOnly = false) => {
    if (!activeChat || !user) return;
    setIsCalling(true);
    setIsVoiceCall(isVoiceOnly);
    iceCandidatesQueue.current = [];
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: isVoiceOnly ? false : { facingMode: 'user' }, 
        audio: true 
      });
      setLocalStream(stream);
      if (localVideoRef.current) localVideoRef.current.srcObject = stream;

      peerConnection.current = new RTCPeerConnection(servers);
      
      peerConnection.current.oniceconnectionstatechange = () => {
        if (peerConnection.current?.iceConnectionState === 'disconnected' || 
            peerConnection.current?.iceConnectionState === 'failed') {
          endCall();
        }
      };

      stream.getTracks().forEach(track => peerConnection.current?.addTrack(track, stream));

      peerConnection.current.onicecandidate = (event) => {
        if (event.candidate) {
          socketRef.current?.send(JSON.stringify({ type: 'ICE_CANDIDATE', candidate: event.candidate }));
        }
      };

      peerConnection.current.ontrack = (event) => {
        setRemoteStream(event.streams[0]);
        if (remoteVideoRef.current) remoteVideoRef.current.srcObject = event.streams[0];
      };

      const offer = await peerConnection.current.createOffer();
      await peerConnection.current.setLocalDescription(offer);

      // Get members for targeted signaling
      let members: string[] = [];
      if (activeChat.type === 'group') {
        const group = groups.find(g => g.id === activeChat.id);
        if (group) members = group.members.filter(m => m !== user.uid);
      } else {
        const contact = contacts.find(c => c.chatId === activeChat.id);
        if (contact) members = [contact.id];
      }

      socketRef.current?.send(JSON.stringify({ 
        type: 'CALL_INITIATED', 
        from: user.displayName || 'Me', 
        fromUid: user.uid,
        chatId: activeChat.id,
        chatName: activeChat.name,
        members,
        isVoiceOnly,
        offer 
      }));
    } catch (err: any) {
      console.error('Error starting call', err);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        alert('Camera/Microphone permission denied. If you are using the app inside a preview, please try opening it in a new tab using the button at the top right.');
      } else {
        alert('Could not access camera/microphone. Please check your settings.');
      }
      endCall();
    }
  };

  const startVoiceCall = () => startCall(true);

  const handleDirectCall = async (isVoiceOnly = false) => {
    if (!directCallNumber || !user) return;
    
    // Search for user with this phone number
    const q = query(collection(db, 'users'), where('phoneNumber', '==', directCallNumber.replace(/\s/g, '')));
    const querySnapshot = await getDocs(q);
    if (querySnapshot.empty) {
      setContactError('User not found with this phone number. They must be registered to receive calls.');
      return;
    }
    const targetUid = querySnapshot.docs[0].id;
    const targetName = querySnapshot.docs[0].data().name || directCallNumber;

    const chatId = [user.uid, targetUid].sort().join('_');
    setActiveChat({ id: chatId, name: targetName, type: 'contact' });
    setShowDirectCallModal(false);
    setDirectCallNumber('');
    
    // Start the call after a small delay to ensure state is updated
    setTimeout(() => startCall(isVoiceOnly), 500);
  };

  const acceptCall = async () => {
    if (!incomingCall) return;
    setCallActive(true);
    setIncomingCall(null);
    iceCandidatesQueue.current = [];
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { facingMode: 'user' }, 
        audio: true 
      });
      setLocalStream(stream);
      if (localVideoRef.current) localVideoRef.current.srcObject = stream;

      peerConnection.current = new RTCPeerConnection(servers);
      
      peerConnection.current.oniceconnectionstatechange = () => {
        if (peerConnection.current?.iceConnectionState === 'disconnected' || 
            peerConnection.current?.iceConnectionState === 'failed') {
          endCall();
        }
      };

      stream.getTracks().forEach(track => peerConnection.current?.addTrack(track, stream));

      peerConnection.current.onicecandidate = (event) => {
        if (event.candidate) {
          socketRef.current?.send(JSON.stringify({ type: 'ICE_CANDIDATE', candidate: event.candidate }));
        }
      };

      peerConnection.current.ontrack = (event) => {
        setRemoteStream(event.streams[0]);
        if (remoteVideoRef.current) remoteVideoRef.current.srcObject = event.streams[0];
      };

      await peerConnection.current.setRemoteDescription(new RTCSessionDescription(incomingCall.offer));
      
      // Process queued candidates
      while (iceCandidatesQueue.current.length > 0) {
        const candidate = iceCandidatesQueue.current.shift();
        if (candidate) {
          await peerConnection.current.addIceCandidate(new RTCIceCandidate(candidate));
        }
      }

      const answer = await peerConnection.current.createAnswer();
      await peerConnection.current.setLocalDescription(answer);

      socketRef.current?.send(JSON.stringify({ type: 'ANSWER', answer }));
    } catch (err: any) {
      console.error('Error accepting call', err);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        alert('Camera/Microphone permission denied. If you are using the app inside a preview, please try opening it in a new tab using the button at the top right.');
      } else {
        alert('Could not access camera/microphone. Please check your settings.');
      }
      endCall();
    }
  };

  const handleOffer = async (offer: any) => {};

  const iceCandidatesQueue = useRef<any[]>([]);

  const handleAnswer = async (answer: any) => {
    if (peerConnection.current) {
      try {
        await peerConnection.current.setRemoteDescription(new RTCSessionDescription(answer));
        setCallActive(true);
        setIsCalling(false);
        
        // Process queued candidates
        while (iceCandidatesQueue.current.length > 0) {
          const candidate = iceCandidatesQueue.current.shift();
          if (candidate) {
            await peerConnection.current.addIceCandidate(new RTCIceCandidate(candidate));
          }
        }
      } catch (err) {
        console.error('Error handling answer', err);
        endCall();
      }
    }
  };

  const handleIceCandidate = async (candidate: any) => {
    if (peerConnection.current) {
      try {
        if (peerConnection.current.remoteDescription) {
          await peerConnection.current.addIceCandidate(new RTCIceCandidate(candidate));
        } else {
          iceCandidatesQueue.current.push(candidate);
        }
      } catch (e) {
        console.error('Error adding ice candidate', e);
      }
    }
  };

  const rejectCall = () => {
    socketRef.current?.send(JSON.stringify({ type: 'CALL_REJECTED' }));
    setIncomingCall(null);
  };

  const endCall = () => {
    socketRef.current?.send(JSON.stringify({ type: 'CALL_ENDED' }));
    if (localStream) {
      localStream.getTracks().forEach(track => track.stop());
    }
    peerConnection.current?.close();
    peerConnection.current = null;
    setLocalStream(null);
    setRemoteStream(null);
    setIsCalling(false);
    setCallActive(false);
    setIncomingCall(null);
  };

  const startRecording = async () => {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        alert('Microphone access is not supported in this browser.');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      recorder.onstop = async () => {
        const audioBlob = new Blob(chunks, { type: 'audio/webm' });
        if (audioBlob.size > 0) {
          await handleSendVoice(audioBlob);
        }
        stream.getTracks().forEach(track => track.stop());
      };

      setMediaRecorder(recorder);
      setAudioChunks(chunks);
      recorder.start();
      setIsRecording(true);
      setRecordingTime(0);
    } catch (err: any) {
      console.error('Error starting recording', err);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        alert('Microphone permission denied. If you are using the app inside a preview, please try opening it in a new tab using the button at the top right.');
      } else {
        alert('Could not access microphone. Please check your settings.');
      }
    }
  };

  const stopRecording = () => {
    if (mediaRecorder && isRecording) {
      mediaRecorder.stop();
      setIsRecording(false);
    }
  };

  const handleSendVoice = async (blob: Blob) => {
    if (!activeChat || !user) return;
    setIsUploading(true);
    try {
      const voiceRef = ref(storage, `chats/${activeChat.id}/voice_${Date.now()}.webm`);
      await uploadBytes(voiceRef, blob);
      const url = await getDownloadURL(voiceRef);

      await addDoc(collection(db, 'chats', activeChat.id, 'messages'), {
        chatId: activeChat.id,
        voiceUrl: url,
        sender: profileName || user.displayName || 'Me',
        senderUid: user.uid,
        timestamp: serverTimestamp()
      });

      // Update chat metadata
      await updateDoc(doc(db, 'chats', activeChat.id), {
        lastMessage: '🎤 Voice Message',
        lastSenderUid: user.uid,
        updatedAt: serverTimestamp()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `chats/${activeChat.id}/messages`);
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeleteMessage = async (messageId: string, mode: 'me' | 'everyone') => {
    if (!activeChat || !user) return;
    try {
      const msgRef = doc(db, 'chats', activeChat.id, 'messages', messageId);
      if (mode === 'me') {
        await updateDoc(msgRef, {
          deletedFor: arrayUnion(user.uid)
        });
      } else {
        // Soft delete for everyone
        await updateDoc(msgRef, {
          isDeletedForEveryone: true,
          // We keep the original data in Firestore but mark it as deleted in UI
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `chats/${activeChat.id}/messages/${messageId}`);
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setIsUpdatingProfile(true);
    try {
      // Update Firestore
      await setDoc(doc(db, 'users', user.uid), {
        name: profileName,
        photoUrl: profilePhoto,
        phoneNumber: profilePhone.replace(/\s/g, ''),
        updatedAt: serverTimestamp()
      }, { merge: true });
      
      // Update Firebase Auth Profile
      if (auth.currentUser) {
        await updateProfile(auth.currentUser, {
          displayName: profileName,
          photoURL: profilePhoto
        });
      }
      
      setShowProfileSettings(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    } finally {
      setIsUpdatingProfile(false);
    }
  };

  const handleProfilePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setIsUploading(true);
    try {
      const photoRef = ref(storage, `profiles/${user.uid}/${Date.now()}_${file.name}`);
      await uploadBytes(photoRef, file);
      const url = await getDownloadURL(photoRef);
      setProfilePhoto(url);
    } catch (err) {
      console.error('Error uploading profile photo', err);
    } finally {
      setIsUploading(false);
    }
  };
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user || !activeChat) return;

    setIsUploading(true);
    try {
      const fileRef = ref(storage, `chats/${activeChat.id}/${Date.now()}_${file.name}`);
      await uploadBytes(fileRef, file);
      const url = await getDownloadURL(fileRef);

      await addDoc(collection(db, 'chats', activeChat.id, 'messages'), {
        chatId: activeChat.id,
        fileUrl: url,
        fileName: file.name,
        fileType: file.type,
        sender: profileName || user.displayName || 'Me',
        senderUid: user.uid,
        timestamp: serverTimestamp()
      });

      // Update chat metadata
      await updateDoc(doc(db, 'chats', activeChat.id), {
        lastMessage: `📁 ${file.name}`,
        lastSenderUid: user.uid,
        updatedAt: serverTimestamp()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `chats/${activeChat.id}/messages`);
    } finally {
      setIsUploading(false);
    }
  };

  const handlePostStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || (!statusText && !statusImageUrl)) return;

    try {
      await addDoc(collection(db, 'statuses'), {
        userId: user.uid,
        userName: profileName || user.displayName || 'Anonymous',
        userPhoto: profilePhoto || user.photoURL || '',
        text: statusText,
        imageUrl: statusImageUrl || '',
        timestamp: serverTimestamp()
      });
      setStatusText('');
      setStatusImageUrl('');
      setShowStatusModal(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'statuses');
    }
  };

  const handleStatusImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    setIsUploading(true);
    try {
      const fileRef = ref(storage, `statuses/${user.uid}/${Date.now()}_${file.name}`);
      await uploadBytes(fileRef, file);
      const url = await getDownloadURL(fileRef);
      setStatusImageUrl(url);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'statuses');
    } finally {
      setIsUploading(false);
    }
  };

  const searchGiphy = async (query: string) => {
    if (!query) return;
    setIsSearchingGiphy(true);
    try {
      const apiKey = import.meta.env.VITE_GIPHY_API_KEY || 'dc6zaTOxFJmzC';
      const res = await fetch(`https://api.giphy.com/v1/gifs/search?api_key=${apiKey}&q=${encodeURIComponent(query)}&limit=12&rating=g`);
      const { data } = await res.json();
      setGiphyResults(data || []);
    } catch (err) {
      console.error('Giphy search error', err);
      setGiphyResults([]);
    } finally {
      setIsSearchingGiphy(false);
    }
  };

  const handleSendGiphy = async (url: string) => {
    if (!user || !activeChat) return;
    try {
      await addDoc(collection(db, 'chats', activeChat.id, 'messages'), {
        text: '',
        imageUrl: url,
        sender: user.displayName || 'Me',
        senderUid: user.uid,
        timestamp: serverTimestamp(),
        type: 'image'
      });
      await updateDoc(doc(db, 'chats', activeChat.id), {
        lastMessage: 'GIF',
        updatedAt: serverTimestamp()
      });
      setShowGiphy(false);
      setGiphySearch('');
      setGiphyResults([]);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `chats/${activeChat.id}/messages`);
    }
  };

  const searchStickers = async (query: string) => {
    if (!query) return;
    setIsSearchingStickers(true);
    try {
      const apiKey = import.meta.env.VITE_GIPHY_API_KEY || 'dc6zaTOxFJmzC';
      const res = await fetch(`https://api.giphy.com/v1/stickers/search?api_key=${apiKey}&q=${encodeURIComponent(query)}&limit=12`);
      const { data } = await res.json();
      setStickerResults(data);
    } catch (err) {
      console.error('Sticker search error', err);
    } finally {
      setIsSearchingStickers(false);
    }
  };

  const handleSendSticker = async (url: string) => {
    if (!activeChat || !user) return;
    try {
      await addDoc(collection(db, 'chats', activeChat.id, 'messages'), {
        chatId: activeChat.id,
        sticker: url,
        sender: profileName || user.displayName || 'Me',
        senderUid: user.uid,
        timestamp: serverTimestamp()
      });
      setShowStickers(false);
      setStickerSearch('');
      setStickerResults([]);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `chats/${activeChat.id}/messages`);
    }
  };

  const handleSendEmoji = (emoji: string) => {
    setNewMessage(prev => prev + emoji);
    setShowEmoji(false);
  };

  const BASIC_STICKERS = [
    'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExM2ZkYmI1ZTYyZDYzYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYmZXA9djFfaW50ZXJuYWxfZ2lmX2J5X2lkJmN0PXM/3o7TKv6MgQ0S574400/giphy.gif', // Hello
    'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExM2ZkYmI1ZTYyZDYzYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYmZXA9djFfaW50ZXJuYWxfZ2lmX2J5X2lkJmN0PXM/26vUxJ9o9TQlhND9u/giphy.gif', // Happy
    'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExM2ZkYmI1ZTYyZDYzYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYmZXA9djFfaW50ZXJuYWxfZ2lmX2J5X2lkJmN0PXM/3o7TKVUn7XYMhxuVCU/giphy.gif', // Sad
    'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExM2ZkYmI1ZTYyZDYzYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYmZXA9djFfaW50ZXJuYWxfZ2lmX2J5X2lkJmN0PXM/26AHON4S8FfXfK8lG/giphy.gif', // Angry
    'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExM2ZkYmI1ZTYyZDYzYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYmZXA9djFfaW50ZXJuYWxfZ2lmX2J5X2lkJmN0PXM/l41lTfR988fS9O6U8/giphy.gif', // Love
    'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExM2ZkYmI1ZTYyZDYzYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYmZXA9djFfaW50ZXJuYWxfZ2lmX2J5X2lkJmN0PXM/3o7TKv6MgQ0S574400/giphy.gif', // Cool
    'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExM2ZkYmI1ZTYyZDYzYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYmZXA9djFfaW50ZXJuYWxfZ2lmX2J5X2lkJmN0PXM/26vUxJ9o9TQlhND9u/giphy.gif', // Wow
    'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExM2ZkYmI1ZTYyZDYzYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYmZXA9djFfaW50ZXJuYWxfZ2lmX2J5X2lkJmN0PXM/3o7TKVUn7XYMhxuVCU/giphy.gif', // Bye
    'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExM2ZkYmI1ZTYyZDYzYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYmZXA9djFfaW50ZXJuYWxfZ2lmX2J5X2lkJmN0PXM/26AHON4S8FfXfK8lG/giphy.gif', // Thanks
    'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExM2ZkYmI1ZTYyZDYzYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYmZXA9djFfaW50ZXJuYWxfZ2lmX2J5X2lkJmN0PXM/l41lTfR988fS9O6U8/giphy.gif', // Sorry
    'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExM2ZkYmI1ZTYyZDYzYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYmZXA9djFfaW50ZXJuYWxfZ2lmX2J5X2lkJmN0PXM/3o7TKv6MgQ0S574400/giphy.gif', // Yes
    'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExM2ZkYmI1ZTYyZDYzYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYmZXA9djFfaW50ZXJuYWxfZ2lmX2J5X2lkJmN0PXM/26vUxJ9o9TQlhND9u/giphy.gif', // No
    'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExM2ZkYmI1ZTYyZDYzYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYmZXA9djFfaW50ZXJuYWxfZ2lmX2J5X2lkJmN0PXM/3o7TKVUn7XYMhxuVCU/giphy.gif', // OK
    'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExM2ZkYmI1ZTYyZDYzYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYmZXA9djFfaW50ZXJuYWxfZ2lmX2J5X2lkJmN0PXM/26AHON4S8FfXfK8lG/giphy.gif', // Wait
    'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExM2ZkYmI1ZTYyZDYzYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYmZXA9djFfaW50ZXJuYWxfZ2lmX2J5X2lkJmN0PXM/l41lTfR988fS9O6U8/giphy.gif', // Go
    'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExM2ZkYmI1ZTYyZDYzYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYmZXA9djFfaW50ZXJuYWxfZ2lmX2J5X2lkJmN0PXM/3o7TKv6MgQ0S574400/giphy.gif', // Stop
    'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExM2ZkYmI1ZTYyZDYzYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYmZXA9djFfaW50ZXJuYWxfZ2lmX2J5X2lkJmN0PXM/26vUxJ9o9TQlhND9u/giphy.gif', // Fun
    'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExM2ZkYmI1ZTYyZDYzYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYmZXA9djFfaW50ZXJuYWxfZ2lmX2J5X2lkJmN0PXM/3o7TKVUn7XYMhxuVCU/giphy.gif', // Party
    'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExM2ZkYmI1ZTYyZDYzYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYmZXA9djFfaW50ZXJuYWxfZ2lmX2J5X2lkJmN0PXM/26AHON4S8FfXfK8lG/giphy.gif', // Sleep
    'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExM2ZkYmI1ZTYyZDYzYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYyYjYmZXA9djFfaW50ZXJuYWxfZ2lmX2J5X2lkJmN0PXM/l41lTfR988fS9O6U8/giphy.gif', // Naraz
  ];

  const BASIC_EMOJIS = [
    '😀', '😃', '😄', '😁', '😆', '😅', '😂', '🤣', '😊', '😇',
    '🙂', '🙃', '😉', '😌', '😍', '🥰', '😘', '😗', '😙', '😚',
    '😋', '😛', '😝', '😜', '🤪', '🤨', '🧐', '🤓', '😎', '🤩',
    '🥳', '😏', '😒', '😞', '😔', '😟', '😕', '🙁', '☹️', '😣',
    '😖', '😫', '😩', '🥺', '😢', '😭', '😤', '😠', '😡', '🤬'
  ];

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !activeChat || !user) return;

    try {
      const msgData = {
        chatId: activeChat.id,
        text: newMessage,
        sender: profileName || user.displayName || 'Me',
        senderUid: user.uid,
        timestamp: serverTimestamp()
      };
      await addDoc(collection(db, 'chats', activeChat.id, 'messages'), msgData);
      
      // Update chat metadata
      await updateDoc(doc(db, 'chats', activeChat.id), {
        lastMessage: newMessage,
        lastSenderUid: user.uid,
        updatedAt: serverTimestamp()
      });
      
      setNewMessage('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `chats/${activeChat.id}/messages`);
    }
  };

  const handleCapturePhoto = async () => {
    if (localVideoRef.current) {
      const canvas = document.createElement('canvas');
      canvas.width = localVideoRef.current.videoWidth;
      canvas.height = localVideoRef.current.videoHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(localVideoRef.current, 0, 0);
        const dataUrl = canvas.toDataURL('image/jpeg');
        setCapturedImage(dataUrl);
      }
    }
  };

  const handleSendCapturedPhoto = async () => {
    if (!capturedImage || !activeChat || !user) return;
    setIsUploading(true);
    try {
      const response = await fetch(capturedImage);
      const blob = await response.blob();
      const fileName = `photo_${Date.now()}.jpg`;
      const storageRef = ref(storage, `chats/${activeChat.id}/${fileName}`);
      await uploadBytes(storageRef, blob);
      const url = await getDownloadURL(storageRef);

      await addDoc(collection(db, 'chats', activeChat.id, 'messages'), {
        chatId: activeChat.id,
        fileUrl: url,
        fileName,
        fileType: 'image/jpeg',
        sender: profileName || user.displayName || 'Me',
        senderUid: user.uid,
        timestamp: serverTimestamp()
      });

      // Update chat metadata
      await updateDoc(doc(db, 'chats', activeChat.id), {
        lastMessage: '📷 Photo',
        lastSenderUid: user.uid,
        updatedAt: serverTimestamp()
      });

      setCapturedImage(null);
      setShowCamera(false);
      // Stop camera stream
      if (localStream) {
        localStream.getTracks().forEach(track => track.stop());
        setLocalStream(null);
      }
    } catch (err) {
      console.error('Error sending captured photo', err);
    } finally {
      setIsUploading(false);
    }
  };

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { facingMode }, 
        audio: false 
      });
      setLocalStream(stream);
      if (localVideoRef.current) localVideoRef.current.srcObject = stream;
      setShowCamera(true);
    } catch (err: any) {
      console.error('Error starting camera', err);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        alert('Camera permission denied. If you are using the app inside a preview, please try opening it in a new tab using the button at the top right.');
      } else {
        alert('Could not access camera. Please check your settings.');
      }
    }
  };

  const handleReact = async (messageId: string, emoji: string) => {
    if (!activeChat || !user) return;
    try {
      const msgRef = doc(db, 'chats', activeChat.id, 'messages', messageId);
      const msgSnap = await getDoc(msgRef);
      if (msgSnap.exists()) {
        const data = msgSnap.data();
        const reactions = data.reactions || {};
        const currentReactions = reactions[emoji] || [];
        const userIndex = currentReactions.indexOf(user.uid);
        
        if (userIndex > -1) {
          currentReactions.splice(userIndex, 1);
          if (currentReactions.length === 0) delete reactions[emoji];
          else reactions[emoji] = currentReactions;
        } else {
          reactions[emoji] = [...currentReactions, user.uid];
        }
        
        await updateDoc(msgRef, { reactions });
      }
      setShowReactions(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `chats/${activeChat.id}/messages/${messageId}`);
    }
  };

  const searchUsers = async (queryStr: string) => {
    if (!queryStr || queryStr.length < 3) {
      setUserSearchResults([]);
      return;
    }
    setIsSearchingUsers(true);
    try {
      const q = query(
        collection(db, 'users'),
        where('name', '>=', queryStr),
        where('name', '<=', queryStr + '\uf8ff'),
        limit(5)
      );
      const querySnapshot = await getDocs(q);
      const results = querySnapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data() }))
        .filter(u => u.id !== user?.uid);
      setUserSearchResults(results);
    } catch (err) {
      console.error('Error searching users:', err);
    } finally {
      setIsSearchingUsers(false);
    }
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setContactError('');

    const phoneRegex = /^\+?[\d\s-]{10,}$/;
    if (!phoneRegex.test(newContactNumber)) {
      setContactError('Please enter a valid phone number (at least 10 digits)');
      return;
    }

    if (contacts.some(c => c.number === newContactNumber)) {
      setContactError('This number is already saved');
      return;
    }

    try {
      // Search for user with this phone number
      const q = query(collection(db, 'users'), where('phoneNumber', '==', newContactNumber.replace(/\s/g, '')));
      const querySnapshot = await getDocs(q);
      let targetUid = newContactNumber.replace(/\s/g, '');
      
      if (!querySnapshot.empty) {
        targetUid = querySnapshot.docs[0].id;
      }

      const chatId = [user.uid, targetUid].sort().join('_');
      // Create chat metadata
      await setDoc(doc(db, 'chats', chatId), {
        id: chatId,
        type: 'private',
        members: [user.uid, targetUid],
        admins: [user.uid],
        createdBy: user.uid,
        name: newContactName,
        updatedAt: serverTimestamp()
      }, { merge: true });

      // Add to user's contacts
      await addDoc(collection(db, 'users', user.uid, 'contacts'), {
        name: newContactName,
        number: newContactNumber.replace(/\s/g, ''),
        chatId: chatId,
        targetUid: targetUid
      });

      setNewContactName('');
      setNewContactNumber('');
      setShowAddContact(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/contacts`);
    }
  };

  const handleDeleteContact = async (contactId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!user) return;
    const contact = contacts.find(c => c.id === contactId);
    if (!contact) return;
    setConfirmModal({
      show: true,
      title: 'Delete Contact',
      message: `Are you sure you want to delete "${contact.name}" from your contacts?`,
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, 'users', user.uid, 'contacts', contactId));
          setConfirmModal(prev => ({ ...prev, show: false }));
          if (activeChat?.id === contact.chatId) setActiveChat(null);
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/contacts/${contactId}`);
        }
      }
    });
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName || !user) return;

    try {
      const groupRef = doc(collection(db, 'chats'));
      const groupId = groupRef.id;
      await setDoc(groupRef, {
        id: groupId,
        type: 'group',
        name: newGroupName,
        members: [user.uid],
        admins: [user.uid],
        createdBy: user.uid,
        updatedAt: serverTimestamp()
      });

      // Send invites to selected members
      for (const memberUid of selectedMembers) {
        await handleInviteToGroup(groupId, memberUid);
      }

      setNewGroupName('');
      setSelectedMembers([]);
      setShowCreateGroup(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'chats');
    }
  };

  const getUserName = (uid: string) => {
    if (uid === user?.uid) return 'You';
    const contact = contacts.find(c => c.id === uid || c.targetUid === uid);
    if (contact) return contact.name;
    return uid.substring(0, 8) + '...'; // Fallback to short UID if not in contacts
  };

  const handleInviteToGroup = async (groupId: string, targetUid: string) => {
    if (!user) return;
    try {
      const group = groups.find(g => g.id === groupId);
      if (!group) return;
      
      const inviteRef = doc(collection(db, 'invites'));
      await setDoc(inviteRef, {
        id: inviteRef.id,
        groupId,
        groupName: group.name,
        invitedBy: user.displayName || 'Someone',
        invitedByUid: user.uid,
        targetUid,
        status: 'pending',
        timestamp: serverTimestamp()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'invites');
    }
  };

  const handleAcceptInvite = async (invite: GroupInvite) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'chats', invite.groupId), {
        members: arrayUnion(user.uid)
      });
      await updateDoc(doc(db, 'invites', invite.id), {
        status: 'accepted'
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `chats/${invite.groupId}`);
    }
  };

  const handleDeclineInvite = async (inviteId: string) => {
    try {
      await updateDoc(doc(db, 'invites', inviteId), {
        status: 'declined'
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'invites');
    }
  };

  const handleRemoveFromGroup = async (groupId: string, targetUid: string) => {
    if (!user) return;
    setConfirmModal({
      show: true,
      title: 'Remove Member',
      message: `Are you sure you want to remove this member from the group?`,
      onConfirm: async () => {
        try {
          await updateDoc(doc(db, 'chats', groupId), {
            members: arrayRemove(targetUid),
            admins: arrayRemove(targetUid)
          });
          setConfirmModal(prev => ({ ...prev, show: false }));
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `chats/${groupId}`);
        }
      }
    });
  };

  const handleMakeAdmin = async (groupId: string, targetUid: string) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'chats', groupId), {
        admins: arrayUnion(targetUid)
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `chats/${groupId}`);
    }
  };

  const handleUpdateGroupIcon = async (groupId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setIsUploading(true);
    try {
      const iconRef = ref(storage, `groups/${groupId}/icon_${Date.now()}_${file.name}`);
      await uploadBytes(iconRef, file);
      const url = await getDownloadURL(iconRef);
      await updateDoc(doc(db, 'chats', groupId), { icon: url });
    } catch (err) {
      console.error('Error updating group icon', err);
    } finally {
      setIsUploading(false);
    }
  };

  const handlePromoteToAdmin = async (groupId: string, memberUid: string) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'chats', groupId), {
        admins: arrayUnion(memberUid)
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `chats/${groupId}`);
    }
  };

  const handleRemoveMember = async (groupId: string, memberUid: string) => {
    if (!user) return;
    try {
      const groupRef = doc(db, 'chats', groupId);
      const groupSnap = await getDoc(groupRef);
      if (groupSnap.exists()) {
        const members = groupSnap.data().members.filter((m: string) => m !== memberUid);
        const admins = groupSnap.data().admins.filter((m: string) => m !== memberUid);
        await updateDoc(groupRef, { members, admins });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `chats/${groupId}`);
    }
  };

  const handleDeleteGroup = async (groupId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!user) return;
    try {
      const groupRef = doc(db, 'chats', groupId);
      const groupSnap = await getDoc(groupRef);
      if (groupSnap.exists()) {
        const groupData = groupSnap.data();
        const isGlobalAdmin = user.email === 'mamta.bisht09@gmail.com';
        const isGroupAdmin = groupData.admins?.includes(user.uid);
        
        if (isGlobalAdmin || isGroupAdmin) {
          setConfirmModal({
            show: true,
            title: 'Delete Group',
            message: `Are you sure you want to delete "${groupData.name}" for everyone? This action cannot be undone.`,
            onConfirm: async () => {
              try {
                await deleteDoc(groupRef);
                setConfirmModal(prev => ({ ...prev, show: false }));
                if (activeChat?.id === groupId) setActiveChat(null);
              } catch (err) {
                handleFirestoreError(err, OperationType.DELETE, `chats/${groupId}`);
              }
            }
          });
        } else {
          setConfirmModal({
            show: true,
            title: 'Leave Group',
            message: `Are you sure you want to leave "${groupData.name}"?`,
            onConfirm: async () => {
              try {
                const members = groupData.members.filter((m: string) => m !== user.uid);
                if (members.length === 0) {
                  await deleteDoc(groupRef);
                } else {
                  await updateDoc(groupRef, { members });
                }
                setConfirmModal(prev => ({ ...prev, show: false }));
                if (activeChat?.id === groupId) setActiveChat(null);
              } catch (err) {
                handleFirestoreError(err, OperationType.UPDATE, `chats/${groupId}`);
              }
            }
          });
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `chats/${groupId}`);
    }
  };

  const toggleMember = (id: string) => {
    setSelectedMembers(prev => 
      prev.includes(id) ? prev.filter(m => m !== id) : [...prev, id]
    );
  };

  if (!isAuthReady) {
    return (
      <div className="h-[100dvh] flex items-center justify-center bg-zinc-50">
        <div className="animate-pulse text-zinc-400 font-bold uppercase tracking-widest">Loading...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="h-[100dvh] flex flex-col items-center justify-center bg-zinc-50 p-6">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white p-12 rounded-[40px] shadow-2xl text-center max-w-md w-full"
        >
          <div className="w-24 h-24 bg-zinc-900 rounded-full flex items-center justify-center mx-auto mb-8 shadow-xl">
            <MessageSquare size={48} className="text-white" />
          </div>
          <h1 className="text-4xl font-black tracking-tighter text-zinc-900 mb-4">BHARAT SAMVAAD <span className="text-zinc-400 text-lg block mt-2 font-medium">( Jai Mata Di )</span></h1>
          <p className="text-zinc-500 mb-10 leading-relaxed">Connect with your friends and family securely. Your data stays on your server.</p>
          
          {authError && (
            <div className="mb-6 p-4 bg-red-50 border border-red-100 rounded-2xl text-red-600 text-sm font-medium animate-shake">
              {authError}
            </div>
          )}

          <button 
            onClick={login}
            className="w-full py-4 bg-zinc-900 text-white rounded-2xl font-bold flex items-center justify-center gap-3 hover:bg-zinc-800 transition-all shadow-lg hover:shadow-xl active:scale-95"
          >
            <LogIn size={20} />
            Sign in with Google
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="flex h-[100dvh] bg-zinc-50 text-zinc-900 font-sans overflow-hidden selection:bg-zinc-900 selection:text-white">
      {/* Sidebar */}
      <div className={`w-full md:w-80 border-r border-zinc-200 bg-white flex flex-col ${activeChat ? 'hidden md:flex' : 'flex'}`}>
        <div className="p-4 border-b border-zinc-100 flex items-center gap-3">
          <button 
            onClick={() => setActiveTab('profile')}
            className="flex-shrink-0 w-10 h-10 rounded-full bg-zinc-100 flex items-center justify-center overflow-hidden border border-zinc-200 hover:ring-2 hover:ring-zinc-200 transition-all"
            title="Profile Settings"
          >
            {profilePhoto ? (
              <img src={profilePhoto} alt="profile" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
            ) : user.photoURL ? (
              <img src={user.photoURL} alt="profile" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
            ) : (
              <User size={20} className="text-zinc-600" />
            )}
          </button>
          
          <div className="flex-1 min-w-0">
            <h1 className="text-lg font-bold tracking-tight text-zinc-800 truncate">Bharat Samvaad</h1>
            <p className="text-[9px] font-bold text-zinc-400 uppercase tracking-widest truncate">( Jai Mata Di )</p>
          </div>

          <div className="flex gap-0.5">
            <button 
              onClick={() => setShowDirectCallModal(true)}
              className="p-2 hover:bg-zinc-100 rounded-full transition-colors relative"
              title="Direct Call"
            >
              <Phone size={18} className="text-zinc-600" />
            </button>
            <button 
              onClick={() => setShowInvitesModal(true)}
              className="p-2 hover:bg-zinc-100 rounded-full transition-colors relative"
              title="Group Invites"
            >
              <Bell size={18} className="text-zinc-600" />
              {groupInvites.length > 0 && (
                <span className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full border border-white" />
              )}
            </button>
            <button 
              onClick={() => setShowAddContact(true)}
              className="p-2 hover:bg-zinc-100 rounded-full transition-colors"
              title="Add Contact"
            >
              <UserPlus size={18} className="text-zinc-600" />
            </button>
            <button 
              onClick={() => setShowCreateGroup(true)}
              className="p-2 hover:bg-zinc-100 rounded-full transition-colors"
              title="Create Group"
            >
              <Users size={18} className="text-zinc-600" />
            </button>
          </div>
        </div>

        <div className="flex border-b border-zinc-100">
          <button 
            onClick={() => setActiveTab('chats')}
            className={`flex-1 py-3 text-xs font-bold uppercase tracking-widest transition-all ${activeTab === 'chats' ? 'text-zinc-900 border-b-2 border-zinc-900' : 'text-zinc-400 hover:text-zinc-600'}`}
          >
            Chats
          </button>
          <button 
            onClick={() => setActiveTab('profile')}
            className={`flex-1 py-3 text-xs font-bold uppercase tracking-widest transition-all ${activeTab === 'profile' ? 'text-zinc-900 border-b-2 border-zinc-900' : 'text-zinc-400 hover:text-zinc-600'}`}
          >
            Profile
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {activeTab === 'chats' ? (
            <>
              <div className="px-4 py-2">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" size={16} />
                  <input 
                    type="text" 
                    placeholder="Search chats..." 
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 bg-zinc-100 border-none rounded-xl text-sm focus:ring-2 focus:ring-zinc-200 transition-all"
                  />
                </div>
              </div>

              <div className="p-4">
                <h2 className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-3">Groups</h2>
                <div className="space-y-1">
                  {groups.filter(g => g.name.toLowerCase().includes(searchTerm.toLowerCase())).map(group => {
                    const isGlobalAdmin = user?.email === 'mamta.bisht09@gmail.com';
                    const isGroupAdmin = group.admins?.includes(user?.uid || '');
                    const canDelete = isGlobalAdmin || isGroupAdmin;
                    return (
                      <div key={group.id} className="group relative">
                        <button
                          onClick={() => setActiveChat({ id: group.id, name: group.name, type: 'group' })}
                          className={`w-full flex items-center gap-3 p-3 rounded-xl transition-all ${activeChat?.id === group.id ? 'bg-zinc-900 text-white' : 'hover:bg-zinc-50'}`}
                        >
                          <div className={`w-10 h-10 rounded-full flex items-center justify-center ${activeChat?.id === group.id ? 'bg-zinc-700' : 'bg-zinc-200'}`}>
                            <Hash size={20} />
                          </div>
                          <div className="text-left flex-1 min-w-0">
                            <div className="font-medium text-sm truncate">{group.name}</div>
                            <div className={`text-xs ${activeChat?.id === group.id ? 'text-zinc-400' : 'text-zinc-500'}`}>
                              {group.members.length} members
                            </div>
                          </div>
                        </button>
                        <button
                          onClick={(e) => handleDeleteGroup(group.id, e)}
                          className={`absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-lg transition-all ${
                            activeChat?.id === group.id 
                              ? 'text-zinc-400 hover:text-white hover:bg-zinc-800' 
                              : canDelete ? 'text-red-400 hover:text-red-600 hover:bg-red-50' : 'text-zinc-400 hover:text-red-500 hover:bg-red-50'
                          }`}
                          title={canDelete ? "Delete Group" : "Leave Group"}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    );
                  })}
                </div>

                <h2 className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mt-6 mb-3">Contacts</h2>
                <div className="space-y-1">
                  {contacts.filter(c => c.name.toLowerCase().includes(searchTerm.toLowerCase())).map(contact => (
                    <div key={contact.id} className="group relative">
                      <button
                        onClick={() => setActiveChat({ id: contact.chatId, name: contact.name, type: 'contact' })}
                        className={`w-full flex items-center gap-3 p-3 rounded-xl transition-all ${activeChat?.id === contact.chatId ? 'bg-zinc-900 text-white' : 'hover:bg-zinc-50'}`}
                      >
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center ${activeChat?.id === contact.chatId ? 'bg-zinc-700' : 'bg-zinc-200'}`}>
                          <User size={20} />
                        </div>
                        <div className="text-left flex-1 min-w-0">
                          <div className="font-medium text-sm truncate">{contact.name}</div>
                          <div className={`text-xs ${activeChat?.id === contact.chatId ? 'text-zinc-400' : 'text-zinc-500'}`}>
                            {contact.number}
                          </div>
                        </div>
                      </button>
                      <button
                        onClick={(e) => handleDeleteContact(contact.id, e)}
                        className={`absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-lg transition-all ${activeChat?.id === contact.chatId ? 'text-zinc-400 hover:text-white hover:bg-zinc-800' : 'text-zinc-400 hover:text-red-500 hover:bg-red-50'}`}
                        title="Delete Contact"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
          <div className="p-6 space-y-6">
            <div className="flex flex-col items-center gap-4">
              <div className="relative group">
                <div className="w-24 h-24 bg-zinc-100 rounded-full flex items-center justify-center overflow-hidden border-2 border-zinc-200 shadow-lg">
                  {profilePhoto ? (
                    <img src={profilePhoto} alt="Profile" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                  ) : (
                    <User size={40} className="text-zinc-300" />
                  )}
                </div>
                <label className="absolute bottom-0 right-0 p-1.5 bg-zinc-900 text-white rounded-full cursor-pointer shadow-md hover:scale-110 transition-all">
                  <Camera size={16} />
                  <input type="file" className="hidden" accept="image/*" onChange={handleProfilePhotoUpload} />
                </label>
              </div>
              <div className="text-center">
                <h3 className="text-lg font-bold text-zinc-800">{profileName || user?.displayName || 'Set your name'}</h3>
                <p className="text-[10px] text-zinc-400 uppercase tracking-widest">{user?.email}</p>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-[10px] font-bold text-zinc-400 uppercase mb-1 block">Display Name</label>
                <input 
                  type="text" 
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full px-4 py-2.5 bg-zinc-100 rounded-xl border-none text-sm focus:ring-2 focus:ring-zinc-200 transition-all"
                  placeholder="Enter your name"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-zinc-400 uppercase mb-1 block">Phone Number</label>
                <input 
                  type="text" 
                  value={profilePhone}
                  onChange={(e) => setProfilePhone(e.target.value)}
                  className="w-full px-4 py-2.5 bg-zinc-100 rounded-xl border-none text-sm focus:ring-2 focus:ring-zinc-200 transition-all"
                  placeholder="Enter your number"
                />
              </div>
              <button 
                onClick={handleUpdateProfile}
                disabled={isUpdatingProfile}
                className="w-full py-3 bg-zinc-900 text-white rounded-xl font-bold shadow-md hover:bg-zinc-800 disabled:opacity-50 transition-all active:scale-95"
              >
                {isUpdatingProfile ? 'Updating...' : 'Save Profile'}
              </button>
            </div>

            <div className="pt-6 border-t border-zinc-100">
              <button 
                onClick={() => auth.signOut()}
                className="w-full py-3 text-red-500 font-bold hover:bg-red-50 rounded-xl transition-all flex items-center justify-center gap-2"
              >
                <LogOut size={18} />
                Logout
              </button>
            </div>
          </div>
        )}
      </div>
    </div>

    {/* Chat Area */}
      <div className={`flex-1 flex flex-col bg-white ${activeChat ? 'flex' : 'hidden md:flex'}`}>
        {activeChat ? (
          <>
            <div className="p-4 border-b border-zinc-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <button 
                  onClick={() => setActiveChat(null)}
                  className="md:hidden p-2 -ml-2 hover:bg-zinc-100 rounded-full transition-colors"
                  title="Back to Chats"
                >
                  <ArrowLeft size={20} className="text-zinc-600" />
                </button>
                <div className="w-10 h-10 rounded-full bg-zinc-900 text-white flex items-center justify-center flex-shrink-0">
                  {activeChat.type === 'group' ? <Hash size={20} /> : <User size={20} />}
                </div>
                <div>
                  <h3 className="font-bold text-zinc-800">{activeChat.name}</h3>
                  <p className="text-xs text-zinc-500">
                    {activeChat.type === 'group' 
                      ? `${groups.find(g => g.id === activeChat.id)?.members.length || 0} members` 
                      : 'Direct Message'}
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                {activeChat.type === 'group' && (
                  <button 
                    onClick={() => setShowGroupSettings(true)}
                    className="p-3 hover:bg-zinc-100 rounded-full text-zinc-600 transition-colors"
                    title="Group Settings"
                  >
                    <Users size={20} />
                  </button>
                )}
                <button 
                  onClick={startVoiceCall}
                  className="p-3 hover:bg-zinc-100 rounded-full text-zinc-600 transition-colors"
                  title="Voice Call"
                >
                  <Phone size={20} />
                </button>
                <button 
                  onClick={() => startCall()}
                  className="p-3 hover:bg-zinc-100 rounded-full text-zinc-600 transition-colors"
                  title="Video Call"
                >
                  <Video size={20} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-zinc-50/50">
              {messages.filter(msg => !msg.deletedFor?.includes(user?.uid || '')).map((msg) => (
                <div 
                  key={msg.id} 
                  className={`flex flex-col ${msg.senderUid === user?.uid ? 'items-end' : 'items-start'}`}
                >
                  <div className="relative group max-w-[70%]">
                    <div className={`p-3 rounded-2xl text-sm shadow-sm ${
                      msg.senderUid === user?.uid 
                        ? 'bg-zinc-900 text-white rounded-tr-none' 
                        : 'bg-white text-zinc-800 rounded-tl-none border border-zinc-100'
                    }`}>
                      {activeChat.type === 'group' && msg.senderUid !== user?.uid && (
                        <div className="text-[10px] font-bold text-zinc-400 uppercase mb-1">{getUserName(msg.senderUid)}</div>
                      )}
                      {msg.isDeletedForEveryone ? (
                        <div className="italic text-zinc-400 text-xs flex items-center gap-1">
                          <Trash2 size={12} />
                          This message was deleted
                        </div>
                      ) : (
                        <>
                          {msg.sticker ? (
                            <img src={msg.sticker} alt="sticker" className="w-32 h-32 object-contain" referrerPolicy="no-referrer" />
                          ) : msg.imageUrl ? (
                            <img src={msg.imageUrl} alt="gif" className="max-w-full rounded-lg shadow-sm" referrerPolicy="no-referrer" />
                          ) : msg.voiceUrl ? (
                            <div className="flex items-center gap-2 min-w-[200px]">
                              <button className="p-2 bg-zinc-800 rounded-full text-white">
                                <Send size={16} className="rotate-90" />
                              </button>
                              <audio src={msg.voiceUrl} controls className="h-8 w-full max-w-[150px]" />
                            </div>
                          ) : msg.fileUrl ? (
                            <div className="flex flex-col gap-2">
                              {msg.fileType?.startsWith('image/') ? (
                                <img src={msg.fileUrl} alt={msg.fileName} className="max-w-full rounded-lg shadow-sm" referrerPolicy="no-referrer" />
                              ) : (
                                <div className="flex items-center gap-2 p-2 bg-zinc-800/50 rounded-xl">
                                  <div className="w-8 h-8 bg-zinc-700 rounded-lg flex items-center justify-center">
                                    <Plus size={16} />
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <div className="text-xs font-bold truncate">{msg.fileName}</div>
                                  </div>
                                  <a href={msg.fileUrl} target="_blank" rel="noopener noreferrer" className="p-1 hover:bg-zinc-600 rounded-lg">
                                    <Send size={14} className="rotate-90" />
                                  </a>
                                </div>
                              )}
                            </div>
                          ) : (
                            <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                          )}
                        </>
                      )}
                      <div className={`text-[10px] mt-1 ${msg.senderUid === user?.uid ? 'text-zinc-400' : 'text-zinc-400'}`}>
                        {msg.timestamp?.toDate ? msg.timestamp.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '...'}
                      </div>
                    </div>

                    {/* Message Actions */}
                    <div className={`absolute top-0 ${msg.senderUid === user?.uid ? '-left-12' : '-right-12'} opacity-0 group-hover:opacity-100 transition-opacity flex flex-col gap-1`}>
                      <button 
                        onClick={() => setShowReactions(showReactions === msg.id ? null : msg.id)}
                        className="p-1.5 hover:bg-zinc-100 rounded-full text-zinc-400 hover:text-zinc-600 transition-colors"
                      >
                        <Smile size={16} />
                      </button>
                      <div className="relative">
                        <button 
                          onClick={(e) => {
                            const menu = document.getElementById(`delete-menu-${msg.id}`);
                            if (menu) menu.classList.toggle('hidden');
                          }}
                          className="p-1.5 hover:bg-zinc-100 rounded-full text-zinc-400 hover:text-red-500 transition-colors"
                        >
                          <Trash2 size={16} />
                        </button>
                        <div id={`delete-menu-${msg.id}`} className="hidden absolute bottom-full mb-2 bg-white rounded-xl shadow-xl border border-zinc-100 p-1 z-10 w-32">
                          <button 
                            onClick={() => {
                              handleDeleteMessage(msg.id, 'me');
                              document.getElementById(`delete-menu-${msg.id}`)?.classList.add('hidden');
                            }}
                            className="w-full text-left px-3 py-2 text-[10px] font-bold uppercase tracking-wider hover:bg-zinc-50 rounded-lg text-zinc-600"
                          >
                            Delete for me
                          </button>
                          {msg.senderUid === user?.uid && (
                            <button 
                              onClick={() => {
                                handleDeleteMessage(msg.id, 'everyone');
                                document.getElementById(`delete-menu-${msg.id}`)?.classList.add('hidden');
                              }}
                              className="w-full text-left px-3 py-2 text-[10px] font-bold uppercase tracking-wider hover:bg-zinc-50 rounded-lg text-red-500"
                            >
                              Delete for everyone
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Reaction Button */}
                    <button 
                      onClick={() => setShowReactions(showReactions === msg.id ? null : msg.id)}
                      className={`absolute -bottom-2 ${msg.senderUid === user?.uid ? '-left-2' : '-right-2'} p-1 bg-white border border-zinc-100 rounded-full shadow-sm opacity-0 group-hover:opacity-100 transition-opacity z-10`}
                    >
                      <Smile size={14} className="text-zinc-400" />
                    </button>

                    {/* Reaction Picker */}
                    <AnimatePresence>
                      {showReactions === msg.id && (
                        <motion.div 
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 10 }}
                          className={`absolute -top-10 ${msg.senderUid === user?.uid ? 'right-0' : 'left-0'} bg-white border border-zinc-100 rounded-full shadow-xl p-1 flex gap-1 z-20`}
                        >
                          {['❤️', '👍', '😂', '😮', '😢', '🔥', '🙏', '🎉', '💔', '🤔', '💯', '✨'].map(emoji => (
                            <button 
                              key={emoji}
                              onClick={() => handleReact(msg.id, emoji)}
                              className="hover:scale-125 transition-transform p-1 text-lg"
                            >
                              {emoji}
                            </button>
                          ))}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Display Reactions */}
                  {msg.reactions && Object.keys(msg.reactions).length > 0 && (
                    <div className={`flex flex-wrap gap-1 mt-1 ${msg.senderUid === user?.uid ? 'justify-end' : 'justify-start'}`}>
                      {Object.entries(msg.reactions).map(([emoji, users]) => (
                        <div key={emoji} className="bg-white border border-zinc-100 rounded-full px-2 py-0.5 text-xs shadow-sm flex items-center gap-1">
                          <span>{emoji}</span>
                          <span className="text-zinc-400 font-bold">{(users as string[]).length}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              <div ref={messagesEndRef} />
            </div>

            <form onSubmit={handleSendMessage} className="p-4 bg-white border-t border-zinc-100 relative">
              {/* Sticker Picker */}
              <AnimatePresence>
                {showStickers && (
                  <motion.div 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 10 }}
                    className="absolute bottom-full left-4 mb-2 bg-white border border-zinc-100 rounded-3xl shadow-2xl p-4 w-72 z-50"
                  >
                    <div className="flex justify-between items-center mb-3">
                      <h4 className="text-sm font-bold text-zinc-800">Stickers</h4>
                      <button onClick={() => setShowStickers(false)} className="text-zinc-400 hover:text-zinc-600">
                        <X size={16} />
                      </button>
                    </div>
                    <div className="flex gap-2 mb-3">
                      <input 
                        type="text" 
                        placeholder="Search stickers..." 
                        value={stickerSearch}
                        onChange={(e) => setStickerSearch(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && searchStickers(stickerSearch)}
                        className="flex-1 px-3 py-1.5 bg-zinc-100 border-none rounded-xl text-xs"
                      />
                      <button 
                        onClick={() => searchStickers(stickerSearch)}
                        className="p-1.5 bg-zinc-900 text-white rounded-xl"
                      >
                        <Search size={14} />
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-1 custom-scrollbar">
                      {isSearchingStickers ? (
                        <div className="col-span-3 py-8 flex justify-center">
                          <div className="w-6 h-6 border-2 border-zinc-900 border-t-transparent rounded-full animate-spin" />
                        </div>
                      ) : stickerResults.length > 0 ? stickerResults.map((gif: any) => (
                        <button 
                          key={gif.id}
                          type="button"
                          onClick={() => handleSendSticker(gif.images.fixed_height.url)}
                          className="hover:scale-105 transition-transform p-1 rounded-xl bg-zinc-50"
                        >
                          <img src={gif.images.fixed_height_small.url} alt="sticker" className="w-full h-16 object-contain rounded-lg" referrerPolicy="no-referrer" />
                        </button>
                      )) : stickerSearch ? (
                        <div className="col-span-3 py-8 text-center text-zinc-400 text-xs">
                          No stickers found for "{stickerSearch}"
                        </div>
                      ) : BASIC_STICKERS.map((url, i) => (
                        <button 
                          key={i}
                          type="button"
                          onClick={() => handleSendSticker(url)}
                          className="hover:scale-105 transition-transform p-1 rounded-xl bg-zinc-50"
                        >
                          <img src={url} alt="sticker" className="w-full h-16 object-cover rounded-lg" referrerPolicy="no-referrer" />
                        </button>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Emoji Picker */}
              <AnimatePresence>
                {showEmoji && (
                  <motion.div 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 10 }}
                    className="absolute bottom-full left-4 mb-2 bg-white border border-zinc-100 rounded-3xl shadow-2xl p-4 w-72 z-50"
                  >
                    <div className="flex justify-between items-center mb-3">
                      <h4 className="text-sm font-bold text-zinc-800">Emojis</h4>
                      <button onClick={() => setShowEmoji(false)} className="text-zinc-400 hover:text-zinc-600">
                        <X size={16} />
                      </button>
                    </div>
                    <div className="grid grid-cols-6 gap-2 max-h-48 overflow-y-auto pr-1 custom-scrollbar">
                      {BASIC_EMOJIS.map((emoji, i) => (
                        <button 
                          key={i}
                          type="button"
                          onClick={() => handleSendEmoji(emoji)}
                          className="text-2xl hover:scale-125 transition-transform p-1 rounded-xl hover:bg-zinc-50"
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Giphy Picker */}
              <AnimatePresence>
                {showGiphy && (
                  <motion.div 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 10 }}
                    className="absolute bottom-full left-4 mb-2 bg-white border border-zinc-100 rounded-3xl shadow-2xl p-4 w-72 z-50"
                  >
                    <div className="flex justify-between items-center mb-3">
                      <h4 className="text-sm font-bold text-zinc-800">GIFs & Stickers</h4>
                      <button onClick={() => setShowGiphy(false)} className="text-zinc-400 hover:text-zinc-600">
                        <X size={16} />
                      </button>
                    </div>
                    <div className="flex gap-2 mb-3">
                      <input 
                        type="text" 
                        placeholder="Search Giphy..." 
                        value={giphySearch}
                        onChange={(e) => setGiphySearch(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && searchGiphy(giphySearch)}
                        className="flex-1 px-3 py-1.5 bg-zinc-100 border-none rounded-xl text-xs"
                      />
                      <button 
                        onClick={() => searchGiphy(giphySearch)}
                        className="p-1.5 bg-zinc-900 text-white rounded-xl"
                      >
                        <Search size={14} />
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-1 custom-scrollbar">
                      {isSearchingGiphy ? (
                        <div className="col-span-3 py-8 flex justify-center">
                          <div className="w-6 h-6 border-2 border-zinc-900 border-t-transparent rounded-full animate-spin" />
                        </div>
                      ) : giphyResults.length > 0 ? giphyResults.map((gif: any) => (
                        <div key={gif.id} className="relative group">
                          <button 
                            type="button"
                            onClick={() => handleSendGiphy(gif.images.fixed_height.url)}
                            className="w-full hover:scale-105 transition-transform p-1 rounded-xl bg-zinc-50"
                          >
                            <img src={gif.images.fixed_height_small.url} alt="gif" className="w-full h-16 object-cover rounded-lg" referrerPolicy="no-referrer" />
                          </button>
                        </div>
                      )) : giphySearch && (
                        <div className="col-span-3 py-8 text-center text-zinc-400 text-xs">
                          No GIFs found for "{giphySearch}"
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="flex gap-2 items-center">
                <div className="flex gap-1">
                  <button 
                    type="button"
                    onClick={() => {
                      setShowEmoji(!showEmoji);
                      setShowStickers(false);
                      setShowGiphy(false);
                    }}
                    className={`p-2 transition-all ${showEmoji ? 'text-zinc-900' : 'text-zinc-400 hover:text-zinc-600'}`}
                  >
                    <Smile size={20} />
                  </button>
                  <button 
                    type="button"
                    onClick={startCamera}
                    className="p-2 text-zinc-400 hover:text-zinc-600 transition-colors"
                  >
                    <Camera size={20} />
                  </button>
                  <label className={`p-3 rounded-2xl cursor-pointer transition-all ${isUploading ? 'bg-zinc-200 animate-pulse' : 'bg-zinc-100 text-zinc-500 hover:bg-zinc-200'}`}>
                    {isUploading ? <div className="w-5 h-5 border-2 border-zinc-400 border-t-transparent rounded-full animate-spin" /> : <Plus size={20} />}
                    <input type="file" className="hidden" onChange={handleFileUpload} disabled={isUploading} />
                  </label>
                </div>
                <input
                  type="text"
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  placeholder="Type a message..."
                  className="flex-1 px-4 py-3 bg-zinc-100 border-none rounded-2xl text-sm focus:ring-2 focus:ring-zinc-200 transition-all"
                />
                {newMessage.trim() ? (
                  <button 
                    type="submit"
                    className="p-3 bg-zinc-900 text-white rounded-2xl hover:bg-zinc-800 transition-all shadow-md active:scale-95"
                  >
                    <Send size={20} />
                  </button>
                ) : (
                  <button 
                    type="button"
                    onMouseDown={startRecording}
                    onMouseUp={stopRecording}
                    onTouchStart={startRecording}
                    onTouchEnd={stopRecording}
                    className={`p-3 rounded-2xl transition-all shadow-md active:scale-95 ${isRecording ? 'bg-red-500 text-white animate-pulse' : 'bg-zinc-900 text-white hover:bg-zinc-800'}`}
                  >
                    {isRecording ? <Hash size={20} /> : <Video size={20} className="rotate-90" />}
                  </button>
                )}
              </div>
              {isRecording && (
                <div className="mt-2 flex items-center gap-2 text-red-500 font-bold text-xs uppercase tracking-widest animate-pulse">
                  <div className="w-2 h-2 bg-red-500 rounded-full"></div>
                  Recording Voice... {Math.floor(recordingTime / 60)}:{(recordingTime % 60).toString().padStart(2, '0')}
                </div>
              )}
            </form>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-zinc-400 p-8 text-center">
            <div className="w-20 h-20 bg-zinc-100 rounded-full flex items-center justify-center mb-4">
              <MessageSquare size={40} />
            </div>
            <h3 className="text-xl font-bold text-zinc-800 mb-2">Welcome to Bharat Samvaad</h3>
            <p className="max-w-xs">Select a contact or group from the sidebar to start messaging.</p>
          </div>
        )}
      </div>

      {/* Modals */}
      <AnimatePresence>
        {showStatusModal && (
          <div className="fixed inset-0 bg-black/20 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl"
            >
              <h3 className="text-xl font-bold mb-4">Post Status</h3>
              <form onSubmit={handlePostStatus} className="space-y-4">
                <div>
                  <label className="text-xs font-bold text-zinc-400 uppercase mb-1 block">Text Status</label>
                  <textarea 
                    value={statusText}
                    onChange={(e) => setStatusText(e.target.value)}
                    className="w-full px-4 py-2 bg-zinc-100 rounded-xl border-none text-sm h-24 resize-none"
                    placeholder="What's on your mind?"
                  />
                </div>
                {statusImageUrl && (
                  <div className="relative w-full aspect-video rounded-xl overflow-hidden mb-2">
                    <img src={statusImageUrl} alt="preview" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    <button 
                      type="button"
                      onClick={() => setStatusImageUrl('')}
                      className="absolute top-2 right-2 p-1 bg-black/50 text-white rounded-full hover:bg-black/70 transition-all"
                    >
                      <X size={16} />
                    </button>
                  </div>
                )}
                <div className="relative">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-zinc-100"></div>
                  </div>
                  <div className="relative flex justify-center text-xs uppercase">
                    <span className="bg-white px-2 text-zinc-400 font-bold">Or Upload Image</span>
                  </div>
                </div>
                <label className={`w-full py-3 rounded-xl font-bold flex items-center justify-center gap-2 cursor-pointer transition-all ${isUploading ? 'bg-zinc-200 text-zinc-400' : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'}`}>
                  {isUploading ? (
                    <div className="w-5 h-5 border-2 border-zinc-400 border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <Plus size={18} />
                  )}
                  <span>{isUploading ? 'Uploading...' : 'Choose Image'}</span>
                  <input type="file" className="hidden" accept="image/*" onChange={handleStatusImageUpload} disabled={isUploading} />
                </label>
                <div className="flex gap-2 pt-2">
                  <button 
                    type="button"
                    onClick={() => setShowStatusModal(false)}
                    className="flex-1 py-2 text-sm font-bold text-zinc-500 hover:bg-zinc-50 rounded-xl transition-colors"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit"
                    disabled={!statusText || isUploading}
                    className="flex-1 py-2 text-sm font-bold bg-zinc-900 text-white rounded-xl hover:bg-zinc-800 disabled:opacity-50 transition-colors"
                  >
                    Post
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Camera Capture Modal */}
      <AnimatePresence>
        {showCamera && (
          <div className="fixed inset-0 bg-black z-[100] flex flex-col items-center justify-center p-4">
            <div className="relative w-full max-w-2xl aspect-video bg-zinc-900 rounded-[40px] overflow-hidden shadow-2xl border-4 border-zinc-800">
              {!capturedImage ? (
                <>
                  <video 
                    ref={localVideoRef} 
                    autoPlay 
                    playsInline 
                    muted 
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute bottom-8 left-0 right-0 flex justify-center gap-6">
                    <button 
                      onClick={() => setFacingMode(prev => prev === 'user' ? 'environment' : 'user')}
                      className="p-4 bg-white/20 backdrop-blur-md text-white rounded-full hover:bg-white/30 transition-all"
                    >
                      <Camera size={24} />
                    </button>
                    <button 
                      onClick={handleCapturePhoto}
                      className="w-16 h-16 bg-white rounded-full border-4 border-zinc-300 hover:scale-110 active:scale-95 transition-all"
                    />
                    <button 
                      onClick={() => {
                        setShowCamera(false);
                        if (localStream) localStream.getTracks().forEach(track => track.stop());
                      }}
                      className="p-4 bg-white/20 backdrop-blur-md text-white rounded-full hover:bg-white/30 transition-all"
                    >
                      <X size={24} />
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <img src={capturedImage} alt="captured" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                  <div className="absolute bottom-8 left-0 right-0 flex justify-center gap-6">
                    <button 
                      onClick={() => setCapturedImage(null)}
                      className="px-8 py-3 bg-white/20 backdrop-blur-md text-white rounded-full font-bold hover:bg-white/30 transition-all"
                    >
                      Retake
                    </button>
                    <button 
                      onClick={handleSendCapturedPhoto}
                      disabled={isUploading}
                      className="px-8 py-3 bg-white text-black rounded-full font-bold flex items-center gap-2 hover:bg-zinc-100 transition-all disabled:opacity-50"
                    >
                      {isUploading ? 'Sending...' : 'Send Photo'}
                      <Send size={18} />
                    </button>
                  </div>
                </>
              )}
            </div>
            <p className="text-zinc-500 mt-6 text-sm font-medium">Smile! Your photo will be sent to the chat.</p>
          </div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {showAddContact && (
          <div className="fixed inset-0 bg-black/20 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-[40px] p-8 w-full max-w-sm shadow-2xl"
            >
              <h3 className="text-2xl font-black text-zinc-900 mb-6">Add Contact</h3>
              
              <div className="mb-6">
                <label className="text-xs font-bold text-zinc-400 uppercase mb-2 block">Search Users</label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" size={16} />
                  <input 
                    type="text" 
                    placeholder="Search by name..." 
                    value={userSearchQuery}
                    onChange={(e) => {
                      setUserSearchQuery(e.target.value);
                      searchUsers(e.target.value);
                    }}
                    className="w-full pl-10 pr-4 py-3 bg-zinc-100 border-none rounded-2xl text-sm focus:ring-2 focus:ring-zinc-200 transition-all"
                  />
                </div>
                {userSearchResults.length > 0 && (
                  <div className="mt-2 bg-zinc-50 rounded-2xl overflow-hidden border border-zinc-100 max-h-40 overflow-y-auto">
                    {userSearchResults.map(result => (
                      <button
                        key={result.id}
                        type="button"
                        onClick={() => {
                          setNewContactName(result.name);
                          setNewContactNumber(result.phoneNumber || '');
                          setUserSearchQuery('');
                          setUserSearchResults([]);
                        }}
                        className="w-full p-3 flex items-center gap-3 hover:bg-zinc-100 transition-all text-left"
                      >
                        <div className="w-8 h-8 bg-zinc-200 rounded-full flex items-center justify-center overflow-hidden">
                          {result.photoUrl ? (
                            <img src={result.photoUrl} alt={result.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                          ) : (
                            <User size={16} className="text-zinc-400" />
                          )}
                        </div>
                        <div>
                          <p className="text-sm font-bold text-zinc-800">{result.name}</p>
                          <p className="text-[10px] text-zinc-400">{result.phoneNumber || 'No number'}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="relative mb-6">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-zinc-100"></div>
                </div>
                <div className="relative flex justify-center text-xs uppercase">
                  <span className="bg-white px-2 text-zinc-400 font-bold">Or Manual Entry</span>
                </div>
              </div>

              <form onSubmit={handleAddContact} className="space-y-4">
                <div>
                  <label className="text-xs font-bold text-zinc-400 uppercase mb-1 block">Name</label>
                  <input 
                    type="text" 
                    value={newContactName}
                    onChange={(e) => setNewContactName(e.target.value)}
                    className="w-full px-4 py-2 bg-zinc-100 rounded-xl border-none text-sm"
                    placeholder="John Doe"
                    required
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-zinc-400 uppercase mb-1 block">Number</label>
                  <input 
                    type="text" 
                    value={newContactNumber}
                    onChange={(e) => {
                      setNewContactNumber(e.target.value);
                      setContactError('');
                    }}
                    className={`w-full px-4 py-2 bg-zinc-100 rounded-xl border-none text-sm ${contactError ? 'ring-2 ring-red-500' : ''}`}
                    placeholder="+91 98765 43210"
                    required
                  />
                  {contactError && (
                    <p className="text-red-500 text-[10px] font-bold mt-1 uppercase tracking-wider">{contactError}</p>
                  )}
                </div>
                <div className="flex gap-2 pt-2">
                  <button 
                    type="button"
                    onClick={() => setShowAddContact(false)}
                    className="flex-1 py-2 text-sm font-bold text-zinc-500 hover:bg-zinc-50 rounded-xl transition-colors"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit"
                    className="flex-1 py-2 text-sm font-bold bg-zinc-900 text-white rounded-xl hover:bg-zinc-800 transition-colors"
                  >
                    Save
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showAddToCallModal && (
          <div className="fixed inset-0 bg-black/20 backdrop-blur-sm flex items-center justify-center p-4 z-[120]">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-[40px] p-8 w-full max-w-sm shadow-2xl"
            >
              <h3 className="text-2xl font-black text-zinc-900 mb-6">Add to Call</h3>
              <div className="space-y-2 max-h-60 overflow-y-auto mb-6 pr-2">
                {contacts.map(contact => (
                  <button
                    key={contact.id}
                    onClick={() => {
                      socketRef.current?.send(JSON.stringify({ 
                        type: 'CALL_INITIATED', 
                        from: user?.displayName || 'Me', 
                        fromUid: user?.uid,
                        chatId: activeChat?.id,
                        chatName: activeChat?.name,
                        offer: peerConnection.current?.localDescription 
                      }));
                      setShowAddToCallModal(false);
                    }}
                    className="w-full p-4 flex items-center gap-3 hover:bg-zinc-50 rounded-2xl transition-all active:scale-95"
                  >
                    <div className="w-10 h-10 bg-zinc-100 rounded-full flex items-center justify-center">
                      <User size={20} className="text-zinc-400" />
                    </div>
                    <div className="text-left">
                      <p className="font-bold text-zinc-800">{contact.name}</p>
                      <p className="text-xs text-zinc-400">{contact.number}</p>
                    </div>
                  </button>
                ))}
              </div>
              <button 
                onClick={() => setShowAddToCallModal(false)}
                className="w-full py-4 bg-zinc-100 text-zinc-900 rounded-2xl font-bold hover:bg-zinc-200 transition-all active:scale-95"
              >
                Cancel
              </button>
            </motion.div>
          </div>
        )}

        {showInviteMemberModal && activeChat?.type === 'group' && (
          <div className="fixed inset-0 bg-black/20 backdrop-blur-sm flex items-center justify-center p-4 z-[120]">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-[40px] p-8 w-full max-w-sm shadow-2xl"
            >
              <h3 className="text-2xl font-black text-zinc-900 mb-6">Invite Member</h3>
              <div className="space-y-2 max-h-60 overflow-y-auto mb-6 pr-2">
                {contacts.filter(c => !groups.find(g => g.id === activeChat.id)?.members.includes(c.id)).map(contact => (
                  <button
                    key={contact.id}
                    onClick={() => {
                      handleInviteToGroup(activeChat.id, contact.id);
                      setShowInviteMemberModal(false);
                    }}
                    className="w-full p-4 flex items-center gap-3 hover:bg-zinc-50 rounded-2xl transition-all active:scale-95"
                  >
                    <div className="w-10 h-10 bg-zinc-100 rounded-full flex items-center justify-center">
                      <User size={20} className="text-zinc-400" />
                    </div>
                    <div className="text-left">
                      <p className="font-bold text-zinc-800">{contact.name}</p>
                      <p className="text-xs text-zinc-400">{contact.number}</p>
                    </div>
                  </button>
                ))}
                {contacts.filter(c => !groups.find(g => g.id === activeChat.id)?.members.includes(c.id)).length === 0 && (
                  <p className="text-center text-zinc-400 py-4 text-sm">No contacts to invite</p>
                )}
              </div>
              <button 
                onClick={() => setShowInviteMemberModal(false)}
                className="w-full py-4 bg-zinc-100 text-zinc-900 rounded-2xl font-bold hover:bg-zinc-200 transition-all active:scale-95"
              >
                Cancel
              </button>
            </motion.div>
          </div>
        )}

        {showProfileSettings && (
          <div className="fixed inset-0 bg-black/20 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl"
            >
              <h3 className="text-xl font-bold mb-4">Profile Settings</h3>
              <form onSubmit={handleUpdateProfile} className="space-y-4">
                <div className="flex flex-col items-center mb-4">
                  <div className="relative w-24 h-24 mb-2">
                    {profilePhoto ? (
                      <img src={profilePhoto} alt="profile" className="w-full h-full rounded-full object-cover border-4 border-zinc-100 shadow-md" referrerPolicy="no-referrer" />
                    ) : (
                      <div className="w-full h-full rounded-full bg-zinc-100 flex items-center justify-center text-zinc-400">
                        <User size={40} />
                      </div>
                    )}
                    <label className="absolute bottom-0 right-0 p-2 bg-zinc-900 text-white rounded-full cursor-pointer shadow-lg hover:bg-zinc-800 transition-all">
                      <Plus size={16} />
                      <input type="file" className="hidden" accept="image/*" onChange={handleProfilePhotoUpload} />
                    </label>
                  </div>
                  <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">Tap to change photo</p>
                </div>
                <div>
                  <label className="text-xs font-bold text-zinc-400 uppercase mb-1 block">Your Name</label>
                  <input 
                    type="text" 
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    className="w-full px-4 py-2 bg-zinc-100 rounded-xl border-none text-sm"
                    placeholder="Enter your name"
                    required
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-zinc-400 uppercase mb-1 block">Phone Number</label>
                  <input 
                    type="text" 
                    value={profilePhone}
                    onChange={(e) => setProfilePhone(e.target.value)}
                    className="w-full px-4 py-2 bg-zinc-100 rounded-xl border-none text-sm"
                    placeholder="+91 9876543210"
                    required
                  />
                  <p className="text-[10px] text-zinc-400 mt-1">Used for others to find you</p>
                </div>
                <div className="flex gap-2 pt-2">
                  <button 
                    type="button"
                    onClick={() => setShowProfileSettings(false)}
                    className="flex-1 py-2 text-sm font-bold text-zinc-500 hover:bg-zinc-50 rounded-xl transition-colors"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit"
                    disabled={isUpdatingProfile || isUploading}
                    className="flex-1 py-2 text-sm font-bold bg-zinc-900 text-white rounded-xl hover:bg-zinc-800 disabled:opacity-50 transition-colors"
                  >
                    {isUpdatingProfile ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}

        {showCreateGroup && (
          <div className="fixed inset-0 bg-black/20 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl"
            >
              <h3 className="text-xl font-bold mb-4">Create Group</h3>
              <form onSubmit={handleCreateGroup} className="space-y-4">
                <div>
                  <label className="text-xs font-bold text-zinc-400 uppercase mb-1 block">Group Name</label>
                  <input 
                    type="text" 
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    className="w-full px-4 py-2 bg-zinc-100 rounded-xl border-none text-sm"
                    placeholder="Family Group"
                    required
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-zinc-400 uppercase mb-1 block">Select Members</label>
                  <div className="max-h-40 overflow-y-auto space-y-1 mt-1">
                    {contacts.map(contact => (
                      <button
                        key={contact.id}
                        type="button"
                        onClick={() => toggleMember(contact.id)}
                        className={`w-full flex items-center gap-3 p-2 rounded-lg transition-all ${selectedMembers.includes(contact.id) ? 'bg-zinc-900 text-white' : 'hover:bg-zinc-50'}`}
                      >
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center ${selectedMembers.includes(contact.id) ? 'bg-zinc-700' : 'bg-zinc-200'}`}>
                          <User size={16} />
                        </div>
                        <div className="text-left flex-1 font-medium text-sm">{contact.name}</div>
                        {selectedMembers.includes(contact.id) && <Plus size={16} className="rotate-45" />}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex gap-2 pt-2">
                  <button 
                    type="button"
                    onClick={() => setShowCreateGroup(false)}
                    className="flex-1 py-2 text-sm font-bold text-zinc-500 hover:bg-zinc-50 rounded-xl transition-colors"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit"
                    disabled={!newGroupName || selectedMembers.length === 0}
                    className="flex-1 py-2 text-sm font-bold bg-zinc-900 text-white rounded-xl hover:bg-zinc-800 disabled:opacity-50 transition-colors"
                  >
                    Create
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}

        {showGroupSettings && activeChat?.type === 'group' && (
          <div className="fixed inset-0 bg-black/20 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl p-6 w-full max-w-md shadow-2xl"
            >
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-bold">Group Settings</h3>
                <button onClick={() => setShowGroupSettings(false)} className="text-zinc-400 hover:text-zinc-600">
                  <X size={24} />
                </button>
              </div>

              {(() => {
                const group = groups.find(g => g.id === activeChat.id);
                if (!group) return null;
                const isGlobalAdmin = user?.email === 'mamta.bisht09@gmail.com';
                const isGroupAdmin = group.admins?.includes(user?.uid || '');
                const isAdmin = isGlobalAdmin || isGroupAdmin;

                return (
                  <div className="space-y-6">
                    <div className="flex flex-col items-center">
                      <div className="relative w-24 h-24 mb-2">
                        {group.icon ? (
                          <img src={group.icon} alt="group icon" className="w-full h-full rounded-full object-cover border-4 border-zinc-100" referrerPolicy="no-referrer" />
                        ) : (
                          <div className="w-full h-full rounded-full bg-zinc-100 flex items-center justify-center text-zinc-400">
                            <Hash size={40} />
                          </div>
                        )}
                        {isAdmin && (
                          <label className="absolute bottom-0 right-0 p-2 bg-zinc-900 text-white rounded-full cursor-pointer shadow-lg">
                            <Plus size={16} />
                            <input type="file" className="hidden" accept="image/*" onChange={(e) => handleUpdateGroupIcon(group.id, e)} />
                          </label>
                        )}
                      </div>
                      <p className="text-sm font-bold text-zinc-800">{group.name}</p>
                    </div>

                    <div>
                      <h4 className="text-xs font-bold text-zinc-400 uppercase mb-3">Members ({group.members.length})</h4>
                      <div className="space-y-2 max-h-60 overflow-y-auto pr-2">
                        {[...group.members].sort((a, b) => getUserName(a).localeCompare(getUserName(b))).map(memberUid => {
                          const isMemberAdmin = group.admins?.includes(memberUid);
                          const isMe = memberUid === user?.uid;
                          return (
                            <div key={memberUid} className="flex items-center justify-between p-2 hover:bg-zinc-50 rounded-xl transition-colors">
                              <div className="flex items-center gap-3">
                                <div className="w-8 h-8 bg-zinc-100 rounded-full flex items-center justify-center text-zinc-400">
                                  <User size={16} />
                                </div>
                                <div>
                                  <p className="text-sm font-medium truncate w-32">
                                    {getUserName(memberUid)}
                                  </p>
                                  {isMemberAdmin && <span className="text-[10px] bg-emerald-100 text-emerald-600 px-1.5 py-0.5 rounded font-bold uppercase">Admin</span>}
                                </div>
                              </div>
                              {isAdmin && !isMe && (
                                <div className="flex gap-1">
                                  {!isMemberAdmin && (
                                    <button 
                                      onClick={() => handleMakeAdmin(group.id, memberUid)}
                                      className="p-2 text-emerald-500 hover:bg-emerald-50 rounded-lg transition-colors"
                                      title="Make Admin"
                                    >
                                      <Shield size={16} />
                                    </button>
                                  )}
                                  <button 
                                    onClick={() => handleRemoveFromGroup(group.id, memberUid)}
                                    className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                                    title="Remove Member"
                                  >
                                    <UserMinus size={16} />
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {isAdmin ? (
                      <div className="space-y-3">
                        <button 
                          onClick={() => setShowInviteMemberModal(true)}
                          className="w-full py-3 bg-zinc-900 text-white rounded-2xl font-bold hover:bg-zinc-800 transition-all flex items-center justify-center gap-2"
                        >
                          <UserPlus size={18} />
                          Invite New Member
                        </button>
                        <button 
                          onClick={async () => {
                            setConfirmModal({
                              show: true,
                              title: 'Delete Group',
                              message: 'Are you sure you want to delete this group? This will remove it for everyone.',
                              onConfirm: async () => {
                                try {
                                  await deleteDoc(doc(db, 'chats', group.id));
                                  setConfirmModal(prev => ({ ...prev, show: false }));
                                  setShowGroupSettings(false);
                                  setActiveChat(null);
                                } catch (err) {
                                  handleFirestoreError(err, OperationType.DELETE, `chats/${group.id}`);
                                }
                              }
                            });
                          }}
                          className="w-full py-3 bg-red-50 text-red-500 rounded-2xl font-bold hover:bg-red-100 transition-all flex items-center justify-center gap-2 border border-red-100"
                        >
                          <Trash2 size={18} />
                          Delete Group
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <button 
                          onClick={(e) => {
                            setShowGroupSettings(false);
                            handleDeleteGroup(group.id, e as any);
                          }}
                          className="w-full py-3 bg-red-50 text-red-500 rounded-2xl font-bold hover:bg-red-100 transition-all flex items-center justify-center gap-2 border border-red-100"
                        >
                          <LogOut size={18} />
                          Leave Group
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {showInvitesModal && (
        <div className="fixed inset-0 bg-black/20 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="bg-white rounded-3xl p-6 w-full max-w-md shadow-2xl"
          >
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-bold">Group Invites</h3>
              <button onClick={() => setShowInvitesModal(false)} className="text-zinc-400 hover:text-zinc-600">
                <X size={24} />
              </button>
            </div>
            <div className="space-y-4 max-h-96 overflow-y-auto pr-2 custom-scrollbar">
              {groupInvites.length === 0 ? (
                <div className="py-12 text-center text-zinc-400">
                  <BellOff size={48} className="mx-auto mb-4 opacity-20" />
                  <p className="font-medium">No pending invites</p>
                </div>
              ) : (
                groupInvites.map(invite => (
                  <div key={invite.id} className="p-4 bg-zinc-50 rounded-2xl border border-zinc-100">
                    <div className="flex justify-between items-start mb-3">
                      <div>
                        <h4 className="font-bold text-zinc-800">{invite.groupName}</h4>
                        <p className="text-xs text-zinc-500">Invited by <span className="font-bold text-zinc-700">{invite.invitedBy}</span></p>
                      </div>
                      <div className="p-2 bg-zinc-200 rounded-full text-zinc-500">
                        <Users size={16} />
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button 
                        onClick={() => handleAcceptInvite(invite)}
                        className="flex-1 py-2 bg-zinc-900 text-white rounded-xl text-sm font-bold hover:bg-zinc-800 transition-all"
                      >
                        Accept
                      </button>
                      <button 
                        onClick={() => handleDeclineInvite(invite.id)}
                        className="flex-1 py-2 bg-zinc-100 text-zinc-600 rounded-xl text-sm font-bold hover:bg-zinc-200 transition-all"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </motion.div>
        </div>
      )}

      {showDirectCallModal && (
        <div className="fixed inset-0 bg-black/20 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="bg-white rounded-3xl p-6 w-full max-w-md shadow-2xl"
          >
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-bold">Direct Call</h3>
              <button onClick={() => setShowDirectCallModal(false)} className="text-zinc-400 hover:text-zinc-600">
                <X size={24} />
              </button>
            </div>
            <div className="space-y-6">
              <div>
                <label className="text-xs font-bold text-zinc-400 uppercase mb-2 block">Phone Number</label>
                <input 
                  type="tel"
                  value={directCallNumber}
                  onChange={(e) => setDirectCallNumber(e.target.value)}
                  placeholder="Enter phone number..."
                  className="w-full px-4 py-3 bg-zinc-100 border-none rounded-2xl text-sm focus:ring-2 focus:ring-zinc-200 transition-all"
                />
              </div>
              <div className="flex gap-3">
                <button 
                  onClick={() => handleDirectCall(true)}
                  disabled={!directCallNumber}
                  className="flex-1 py-4 bg-zinc-100 text-zinc-800 rounded-2xl font-bold flex items-center justify-center gap-2 hover:bg-zinc-200 disabled:opacity-50 transition-all"
                >
                  <Phone size={20} />
                  Audio Call
                </button>
                <button 
                  onClick={() => handleDirectCall(false)}
                  disabled={!directCallNumber}
                  className="flex-1 py-4 bg-zinc-900 text-white rounded-2xl font-bold flex items-center justify-center gap-2 hover:bg-zinc-800 disabled:opacity-50 transition-all shadow-lg"
                >
                  <Video size={20} />
                  Video Call
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}

      <AnimatePresence>
        {(isCalling || callActive) && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-zinc-900 z-[100] flex flex-col items-center justify-center p-6"
          >
            <div className="relative w-full max-w-4xl aspect-video bg-zinc-800 rounded-3xl overflow-hidden shadow-2xl border border-zinc-700">
              {!isVoiceCall ? (
                <>
                  <video 
                    ref={remoteVideoRef} 
                    autoPlay 
                    playsInline 
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-4 right-4 w-1/4 aspect-video bg-zinc-900 rounded-2xl overflow-hidden border-2 border-zinc-700 shadow-xl">
                    <video 
                      ref={localVideoRef} 
                      autoPlay 
                      playsInline 
                      muted 
                      className="w-full h-full object-cover"
                    />
                  </div>
                </>
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center bg-zinc-900">
                  <div className="w-32 h-32 bg-zinc-800 rounded-full flex items-center justify-center mb-6 border-4 border-zinc-700">
                    <User size={64} className="text-zinc-500" />
                  </div>
                  <h2 className="text-3xl font-black text-white mb-2">{activeChat?.name}</h2>
                  <p className="text-emerald-500 font-bold animate-pulse">
                    {callActive ? 'Voice Call Active' : 'Calling...'}
                  </p>
                </div>
              )}
              
              <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex gap-4">
                {!isVoiceCall && (
                  <button 
                    onClick={switchCamera}
                    className="p-4 bg-zinc-800 text-white rounded-full hover:bg-zinc-700 transition-all shadow-xl hover:scale-110 active:scale-95"
                    title="Switch Camera"
                  >
                    <Camera size={24} />
                  </button>
                )}
                <button 
                  onClick={() => setShowAddToCallModal(true)}
                  className="p-4 bg-zinc-800 text-white rounded-full hover:bg-zinc-700 transition-all shadow-xl hover:scale-110 active:scale-95"
                  title="Add Member"
                >
                  <UserPlus size={24} />
                </button>
                <button 
                  onClick={endCall}
                  className="p-4 bg-red-500 text-white rounded-full hover:bg-red-600 transition-all shadow-xl hover:scale-110 active:scale-95"
                >
                  <PhoneOff size={24} />
                </button>
              </div>

              {!callActive && !isVoiceCall && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-900/50 backdrop-blur-sm">
                  <div className="w-20 h-20 bg-zinc-800 rounded-full flex items-center justify-center mb-4 animate-pulse">
                    <User size={40} className="text-zinc-400" />
                  </div>
                  <h2 className="text-xl font-bold text-white mb-1">Calling...</h2>
                  <p className="text-zinc-400 mb-8">{activeChat?.name}</p>
                  <button 
                    onClick={endCall}
                    className="px-8 py-3 bg-red-500 text-white rounded-2xl font-bold hover:bg-red-600 transition-all shadow-xl active:scale-95 flex items-center gap-2"
                  >
                    <PhoneOff size={20} />
                    Cancel Call
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Confirm Modal */}
      <AnimatePresence>
        {confirmModal.show && (
          <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-[150]">
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="bg-white rounded-[32px] p-8 w-full max-w-sm shadow-2xl"
            >
              <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-6">
                <Trash2 size={28} className="text-red-500" />
              </div>
              <h3 className="text-xl font-bold text-zinc-900 mb-2 text-center">{confirmModal.title}</h3>
              <p className="text-zinc-500 mb-8 text-center text-sm leading-relaxed">{confirmModal.message}</p>
              <div className="flex gap-3">
                <button 
                  onClick={() => setConfirmModal(prev => ({ ...prev, show: false }))}
                  className="flex-1 py-3.5 bg-zinc-100 text-zinc-900 rounded-2xl font-bold hover:bg-zinc-200 transition-all active:scale-95"
                >
                  Cancel
                </button>
                <button 
                  onClick={confirmModal.onConfirm}
                  className="flex-1 py-3.5 bg-red-500 text-white rounded-2xl font-bold hover:bg-red-600 transition-all shadow-lg active:scale-95"
                >
                  Confirm
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Incoming Call Modal */}
      <AnimatePresence>
        {incomingCall && (
          <div className="fixed inset-0 bg-black/40 backdrop-blur-md flex items-center justify-center p-4 z-[110]">
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="bg-white rounded-[40px] p-8 w-full max-w-sm shadow-2xl text-center"
            >
              <div className="w-20 h-20 bg-zinc-100 rounded-full flex items-center justify-center mx-auto mb-6">
                <Video size={32} className="text-zinc-900" />
              </div>
              <h3 className="text-2xl font-black text-zinc-900 mb-1">Incoming Video Call</h3>
              <p className="text-zinc-500 mb-2 font-medium">from {incomingCall.from}</p>
              {incomingCall.chatName && (
                <p className="text-xs font-bold text-zinc-400 uppercase tracking-widest mb-8">in {incomingCall.chatName}</p>
              )}
              {!incomingCall.chatName && <div className="mb-8" />}
              <div className="flex gap-3">
                <button 
                  onClick={rejectCall}
                  className="flex-1 py-4 bg-zinc-100 text-zinc-900 rounded-2xl font-bold hover:bg-zinc-200 transition-all active:scale-95"
                >
                  Decline
                </button>
                <button 
                  onClick={acceptCall}
                  className="flex-1 py-4 bg-zinc-900 text-white rounded-2xl font-bold hover:bg-zinc-800 transition-all shadow-lg active:scale-95 flex items-center justify-center gap-2"
                >
                  <Video size={18} />
                  Accept
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
