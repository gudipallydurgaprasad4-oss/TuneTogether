import { useEffect, useRef, useState, useCallback } from 'react';
import { Socket } from 'socket.io-client';
import { apiRequest } from '../services/api';

interface IceResponse {
  iceServers: RTCIceServer[];
  hasTurnConfigured: boolean;
}

interface UseVoiceChatOptions {
  socket: Socket | null;
  roomId: string;
  currentUserId?: string;
  onError?: (msg: string) => void;
}

export function useVoiceChat({
  socket,
  roomId,
  currentUserId,
  onError,
}: UseVoiceChatOptions) {
  const [joined, setJoined] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [hasTurn, setHasTurn] = useState(false);
  const [connectedPeers, setConnectedPeers] = useState<string[]>([]);

  const localStreamRef = useRef<MediaStream | null>(null);
  const pcsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingCandidatesRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const remoteAudiosRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const iceServersRef = useRef<RTCIceServer[]>([
    { urls: 'stun:stun.l.google.com:19302' },
  ]);
  const joinedRef = useRef(false);
  const speakerMutedRef = useRef(false);
  const vadTimerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    speakerMutedRef.current = speakerMuted;
    for (const audio of remoteAudiosRef.current.values()) {
      audio.muted = speakerMuted;
    }
  }, [speakerMuted]);

  const cleanupPeer = useCallback((peerId: string) => {
    const pc = pcsRef.current.get(peerId);
    if (pc) {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.onconnectionstatechange = null;
      pc.close();
      pcsRef.current.delete(peerId);
    }
    pendingCandidatesRef.current.delete(peerId);
    const audio = remoteAudiosRef.current.get(peerId);
    if (audio) {
      audio.srcObject = null;
      audio.remove();
      remoteAudiosRef.current.delete(peerId);
    }
    setConnectedPeers(Array.from(pcsRef.current.keys()));
  }, []);

  const leaveVoice = useCallback(() => {
    if (vadTimerRef.current) {
      window.clearInterval(vadTimerRef.current);
      vadTimerRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    for (const peerId of Array.from(pcsRef.current.keys())) {
      cleanupPeer(peerId);
    }
    if (joinedRef.current && socket?.connected) {
      socket.emit('voice:leave');
    }
    joinedRef.current = false;
    setJoined(false);
    setIsSpeaking(false);
    setIsMuted(false);
    setConnectedPeers([]);
  }, [cleanupPeer, socket]);

  const createPeerConnection = useCallback(
    (peerId: string): RTCPeerConnection => {
      if (pcsRef.current.has(peerId)) {
        return pcsRef.current.get(peerId)!;
      }

      const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });

      if (localStreamRef.current) {
        for (const track of localStreamRef.current.getTracks()) {
          pc.addTrack(track, localStreamRef.current);
        }
      }

      pc.onicecandidate = (event) => {
        if (event.candidate && socket?.connected) {
          socket.emit('voice:ice-candidate', {
            targetUserId: peerId,
            candidate: event.candidate.toJSON(),
          });
        }
      };

      pc.ontrack = (event) => {
        const [remoteStream] = event.streams;
        if (!remoteStream) return;
        let audio = remoteAudiosRef.current.get(peerId);
        if (!audio) {
          audio = document.createElement('audio');
          audio.autoplay = true;
          audio.muted = speakerMutedRef.current;
          remoteAudiosRef.current.set(peerId, audio);
        }
        audio.srcObject = remoteStream;
        audio.play().catch(() => {});
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          cleanupPeer(peerId);
        } else {
          setConnectedPeers(Array.from(pcsRef.current.keys()));
        }
      };

      pcsRef.current.set(peerId, pc);
      setConnectedPeers(Array.from(pcsRef.current.keys()));
      return pc;
    },
    [cleanupPeer, socket]
  );

  const joinVoice = useCallback(async () => {
    if (!socket || !currentUserId || joinedRef.current) return;

    try {
      const iceRes = await apiRequest<IceResponse>('/voice/ice-servers');
      if (iceRes.iceServers?.length) {
        iceServersRef.current = iceRes.iceServers;
      }
      setHasTurn(Boolean(iceRes.hasTurnConfigured));
    } catch {
      // keep default STUN
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      localStreamRef.current = stream;
      joinedRef.current = true;
      setJoined(true);
      setIsMuted(false);

      // Voice activity detection for "Speaking" status
      try {
        const ctx = new AudioContext();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        let lastSpeaking = false;

        vadTimerRef.current = window.setInterval(() => {
          const track = stream.getAudioTracks()[0];
          if (!track || !track.enabled) {
            if (lastSpeaking) {
              lastSpeaking = false;
              setIsSpeaking(false);
              socket.emit('voice:speaking', { isSpeaking: false });
            }
            return;
          }
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          const avg = sum / data.length;
          const speakingNow = avg > 18;
          if (speakingNow !== lastSpeaking) {
            lastSpeaking = speakingNow;
            setIsSpeaking(speakingNow);
            socket.emit('voice:speaking', { isSpeaking: speakingNow });
          }
        }, 220);
      } catch {
        // AudioContext VAD optional
      }

      socket.emit('voice:join');
    } catch (err) {
      const message =
        err instanceof Error
          ? `Microphone access failed: ${err.message}`
          : 'Microphone access was denied';
      onError?.(message);
    }
  }, [currentUserId, onError, socket]);

  const toggleMute = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream || !socket) return;
    const nextMuted = !isMuted;
    stream.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });
    setIsMuted(nextMuted);
    if (nextMuted) setIsSpeaking(false);
    socket.emit('voice:mute-state', { isMuted: nextMuted });
  }, [isMuted, socket]);

  const toggleSpeaker = useCallback(() => {
    setSpeakerMuted((s) => !s);
  }, []);

  useEffect(() => {
    if (!socket) return;

    const handlePeers = async ({
      peers,
    }: {
      peers: Array<{ userId: string }>;
    }) => {
      if (!joinedRef.current) return;
      for (const peer of peers) {
        if (peer.userId === currentUserId) continue;
        const pc = createPeerConnection(peer.userId);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit('voice:offer', {
          targetUserId: peer.userId,
          sdp: offer,
        });
      }
    };

    const handleOffer = async ({
      fromUserId,
      sdp,
    }: {
      fromUserId: string;
      sdp: RTCSessionDescriptionInit;
    }) => {
      if (!joinedRef.current) return;
      const pc = createPeerConnection(fromUserId);
      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      const queued = pendingCandidatesRef.current.get(fromUserId) || [];
      for (const cand of queued) {
        await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
      }
      pendingCandidatesRef.current.delete(fromUserId);

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit('voice:answer', {
        targetUserId: fromUserId,
        sdp: answer,
      });
    };

    const handleAnswer = async ({
      fromUserId,
      sdp,
    }: {
      fromUserId: string;
      sdp: RTCSessionDescriptionInit;
    }) => {
      const pc = pcsRef.current.get(fromUserId);
      if (!pc) return;
      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      const queued = pendingCandidatesRef.current.get(fromUserId) || [];
      for (const cand of queued) {
        await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
      }
      pendingCandidatesRef.current.delete(fromUserId);
    };

    const handleIce = async ({
      fromUserId,
      candidate,
    }: {
      fromUserId: string;
      candidate: RTCIceCandidateInit;
    }) => {
      const pc = pcsRef.current.get(fromUserId);
      if (pc && pc.remoteDescription) {
        await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
      } else {
        const list = pendingCandidatesRef.current.get(fromUserId) || [];
        list.push(candidate);
        pendingCandidatesRef.current.set(fromUserId, list);
      }
    };

    const handlePeerLeft = ({ userId }: { userId: string }) => {
      cleanupPeer(userId);
    };

    socket.on('voice:peers', handlePeers);
    socket.on('voice:offer', handleOffer);
    socket.on('voice:answer', handleAnswer);
    socket.on('voice:ice-candidate', handleIce);
    socket.on('voice:peer-left', handlePeerLeft);

    return () => {
      socket.off('voice:peers', handlePeers);
      socket.off('voice:offer', handleOffer);
      socket.off('voice:answer', handleAnswer);
      socket.off('voice:ice-candidate', handleIce);
      socket.off('voice:peer-left', handlePeerLeft);
    };
  }, [cleanupPeer, createPeerConnection, currentUserId, socket]);

  useEffect(() => {
    return () => {
      leaveVoice();
    };
  }, [leaveVoice, roomId]);

  return {
    joined,
    isMuted,
    speakerMuted,
    isSpeaking,
    hasTurn,
    connectedPeers,
    joinVoice,
    leaveVoice,
    toggleMute,
    toggleSpeaker,
  };
}
