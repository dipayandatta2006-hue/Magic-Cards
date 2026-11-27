import { useCallback, useEffect, useRef, useState } from 'react';
import type { MicMode, RoomStateView } from '../shared/types.ts';

interface UseVoiceChatOptions {
  myUid: string | null;
  room: RoomStateView | null;
  sendMessage: (msg: {
    type: 'voice:mic_state' | 'voice:speaking' | 'webrtc:signal';
    enabled?: boolean;
    speaking?: boolean;
    toUid?: string;
    signalType?: 'offer' | 'answer' | 'ice';
    payload?: unknown;
  }) => void;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

export function useVoiceChat({ myUid, room, sendMessage }: UseVoiceChatOptions) {
  const [micEnabled, setMicEnabled] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);

  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const audioElsRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const audioCtxRef = useRef<AudioContext | null>(null);
  const vadTimerRef = useRef<number | null>(null);
  const lastSpeakingRef = useRef(false);

  const mySeat = room?.seats.find((s) => s.occupantUid === myUid) ?? null;
  const micMode: MicMode = room?.micMode ?? 'OPEN_ALL';

  const getAllowedPeerUids = useCallback((): string[] => {
    if (!room || !myUid || !mySeat) return [];
    return room.seats
      .filter((s) => {
        if (!s.occupantUid || s.isBot || s.occupantUid === myUid || !s.connected) return false;
        if (room.mode === 'TEAM' && room.micMode === 'PRIVATE_TEAM') {
          return mySeat.teamId !== null && s.teamId === mySeat.teamId;
        }
        return true;
      })
      .map((s) => s.occupantUid!);
  }, [room, myUid, mySeat]);

  const closePeer = useCallback((peerUid: string) => {
    const pc = peersRef.current.get(peerUid);
    if (pc) {
      pc.close();
      peersRef.current.delete(peerUid);
    }
    const audio = audioElsRef.current.get(peerUid);
    if (audio) {
      audio.srcObject = null;
      audio.remove();
      audioElsRef.current.delete(peerUid);
    }
  }, []);

  const closeAllPeers = useCallback(() => {
    for (const uid of Array.from(peersRef.current.keys())) {
      closePeer(uid);
    }
  }, [closePeer]);

  const createPeerConnection = useCallback(
    (peerUid: string): RTCPeerConnection => {
      const existing = peersRef.current.get(peerUid);
      if (existing) return existing;

      const pc = new RTCPeerConnection(RTC_CONFIG);
      peersRef.current.set(peerUid, pc);

      if (localStreamRef.current) {
        for (const track of localStreamRef.current.getTracks()) {
          pc.addTrack(track, localStreamRef.current);
        }
      }

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          sendMessage({
            type: 'webrtc:signal',
            toUid: peerUid,
            signalType: 'ice',
            payload: ev.candidate,
          });
        }
      };

      pc.ontrack = (ev) => {
        let audio = audioElsRef.current.get(peerUid);
        if (!audio) {
          audio = document.createElement('audio');
          audio.autoplay = true;
          audio.muted = speakerMuted;
          audioElsRef.current.set(peerUid, audio);
        }
        audio.srcObject = ev.streams[0] ?? null;
      };

      return pc;
    },
    [sendMessage, speakerMuted],
  );

  // Sync speaker mute to active audio elements
  useEffect(() => {
    for (const audio of audioElsRef.current.values()) {
      audio.muted = speakerMuted;
    }
  }, [speakerMuted]);

  // Enforce allowed peer list whenever room seats or micMode change
  useEffect(() => {
    if (!room || !myUid) {
      closeAllPeers();
      return;
    }

    const allowed = new Set(getAllowedPeerUids());
    for (const existingUid of Array.from(peersRef.current.keys())) {
      if (!allowed.has(existingUid)) {
        closePeer(existingUid);
      }
    }

    if (micEnabled && localStreamRef.current) {
      for (const peerUid of allowed) {
        if (!peersRef.current.has(peerUid) && myUid < peerUid) {
          const pc = createPeerConnection(peerUid);
          void pc
            .createOffer()
            .then((offer) => pc.setLocalDescription(offer).then(() => offer))
            .then((offer) => {
              sendMessage({
                type: 'webrtc:signal',
                toUid: peerUid,
                signalType: 'offer',
                payload: offer,
              });
            })
            .catch(() => {});
        }
      }
    }
  }, [room, myUid, micMode, micEnabled, getAllowedPeerUids, closePeer, closeAllPeers, createPeerConnection, sendMessage]);

  const stopLocalMic = useCallback(() => {
    if (vadTimerRef.current !== null) {
      window.clearInterval(vadTimerRef.current);
      vadTimerRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) {
        track.stop();
      }
      localStreamRef.current = null;
    }
    if (lastSpeakingRef.current) {
      lastSpeakingRef.current = false;
      sendMessage({ type: 'voice:speaking', speaking: false });
    }
    setMicEnabled(false);
    sendMessage({ type: 'voice:mic_state', enabled: false });
  }, [sendMessage]);

  const toggleMic = useCallback(async () => {
    setMicError(null);
    if (micEnabled) {
      stopLocalMic();
      closeAllPeers();
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMicError('Microphone access is unavailable in this browser context.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      localStreamRef.current = stream;
      setMicEnabled(true);
      sendMessage({ type: 'voice:mic_state', enabled: true });

      // Speaking volume detector
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctor) {
        const ctx = new Ctor();
        audioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        vadTimerRef.current = window.setInterval(() => {
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          const avg = sum / data.length;
          const isSpeaking = avg > 18;
          if (isSpeaking !== lastSpeakingRef.current) {
            lastSpeakingRef.current = isSpeaking;
            sendMessage({ type: 'voice:speaking', speaking: isSpeaking });
          }
        }, 180);
      }

      // Initiate WebRTC offers to permitted peers
      const allowed = getAllowedPeerUids();
      for (const peerUid of allowed) {
        const pc = createPeerConnection(peerUid);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        sendMessage({
          type: 'webrtc:signal',
          toUid: peerUid,
          signalType: 'offer',
          payload: offer,
        });
      }
    } catch {
      setMicError('Microphone permission was denied.');
      setMicEnabled(false);
    }
  }, [micEnabled, stopLocalMic, closeAllPeers, sendMessage, getAllowedPeerUids, createPeerConnection]);

  const handleIncomingSignal = useCallback(
    async (fromUid: string, signalType: 'offer' | 'answer' | 'ice', payload: unknown) => {
      const allowed = new Set(getAllowedPeerUids());
      if (!allowed.has(fromUid)) return;

      const pc = createPeerConnection(fromUid);
      try {
        if (signalType === 'offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(payload as RTCSessionDescriptionInit));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          sendMessage({
            type: 'webrtc:signal',
            toUid: fromUid,
            signalType: 'answer',
            payload: answer,
          });
        } else if (signalType === 'answer') {
          await pc.setRemoteDescription(new RTCSessionDescription(payload as RTCSessionDescriptionInit));
        } else if (signalType === 'ice') {
          await pc.addIceCandidate(new RTCIceCandidate(payload as RTCIceCandidateInit));
        }
      } catch {
        // Ignore transient signaling race errors
      }
    },
    [getAllowedPeerUids, createPeerConnection, sendMessage],
  );

  // Clean up on unmount or leaving room
  useEffect(() => {
    if (!room) {
      stopLocalMic();
      closeAllPeers();
    }
  }, [room, stopLocalMic, closeAllPeers]);

  useEffect(() => {
    return () => {
      stopLocalMic();
      closeAllPeers();
    };
  }, [stopLocalMic, closeAllPeers]);

  return {
    micEnabled,
    speakerMuted,
    setSpeakerMuted,
    micError,
    toggleMic,
    handleIncomingSignal,
  };
}
