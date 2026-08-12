import { useCallback, useEffect, useRef, useState } from "react";
import socket from "../services/socket";

const ROOM_ID = "reneo-room-001";

const turnUrl = import.meta.env.VITE_TURN_URL;
const turnUsername = import.meta.env.VITE_TURN_USERNAME;
const turnPassword = import.meta.env.VITE_TURN_PASSWORD;

const ICE_SERVERS = {
  iceServers: [
    {
      urls: "stun:stun.l.google.com:19302",
    },
    {
      urls: turnUrl,
      username: turnUsername,
      credential: turnPassword,
    },
  ],
};

export function useWebRTC() {
  const localStreamRef = useRef(null);
  const peerConnectionRef = useRef(null);
  const reconnectTimerRef = useRef(null);
  const pendingCandidatesRef = useRef([]);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const cameraTrackRef = useRef(null);
  const screenTrackRef = useRef(null);

  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);

  const [connectionState, setConnectionState] = useState("new");
  const [error, setError] = useState("");

  const createPeerConnection = useCallback(() => {
    const peerConnection = new RTCPeerConnection(ICE_SERVERS);
    peerConnectionRef.current = peerConnection;

    peerConnection.ontrack = (event) => {
      console.log("Remote track received");

      const [streams] = event.streams;

      if (streams) {
        setRemoteStream(streams);
      }
    };

    peerConnection.onconnectionstatechange = () => {
      const state = peerConnection.connectionState;
      console.log("Peer connection state:", state);

      switch (state) {
        case "new":
          setConnectionState("ready");
          break;

        case "connecting":
          setConnectionState("connecting");

          break;

        case "connected":
          setConnectionState("connected");
          if (reconnectTimerRef.current) {
            clearTimeout(reconnectTimerRef.current);
            reconnectTimerRef.current = null;
          }
          setError("");

          break;

        case "disconnected":
          setConnectionState("reconnecting");

          break;

        case "failed":
          setConnectionState("failed");

          setError(
            "The connection failed. Check your network connection and try again.",
          );

          break;

        case "closed":
          setConnectionState("disconnected");

          break;

        default:
          break;
      }
    };

    peerConnection.onicecandidate = (event) => {
      if (!event.candidate) return;
      console.log("ICE candidate:", event.candidate.candidate);
      socket.emit("ice-candidate", {
        candidate: event.candidate,
        roomId: ROOM_ID,
      });
    };

    peerConnection.oniceconnectionstatechange = () => {
      const state = peerConnection.iceConnectionState;

      console.log("ICE connection state:", state);

      if (state === "checking") {
        setConnectionState("connecting");
      }

      if (state === "connected" || state === "completed") {
        setConnectionState("connected");
      }

      if (state === "disconnected") {
        setConnectionState("reconnecting");
      }

      if (state === "failed") {
        setConnectionState("failed");

        setError(
          "Unable to establish a network connection. Check your internet connection and try again.",
        );
      }
    };

    return peerConnection;
  }, []);

  const logConnectionStats = useCallback(async () => {
    const peerConnection = peerConnectionRef.current;

    if (!peerConnection) {
      return;
    }

    const stats = await peerConnection.getStats();

    stats.forEach((report) => {
      if (report.type === "candidate-pair" && report.state === "succeeded") {
        console.log("Selected candidate pair:", report);
      }
    });
  }, []);

  const handleDisconnected = useCallback(() => {
    setConnectionState("reconnecting");
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
    }

    reconnectTimerRef.current = setTimeout(() => {
      const peerConnection = peerConnectionRef.current;
      if (!peerConnection) return;

      if (peerConnection.connectionState === "disconnected") {
        setConnectionState("disconnected");
        setError(
          "The connection was lost. Please check your network and try joining again.",
        );
      }
    }, 10000);
  }, []);

  const addLocalTracks = useCallback((peerConnection, stream) => {
    stream.getTracks().forEach((track) => {
      peerConnection.addTrack(track, stream);
    });
  }, []);

  const initializeMedia = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });

      const videoTrack = stream.getVideoTracks()[0];
      cameraTrackRef.current = videoTrack;

      localStreamRef.current = stream;
      setLocalStream(stream);

      return stream;
    } catch (error) {
      console.error("Failed to access media:", error);
      if (error.name === "NotAllowedError") {
        setError(
          "Camera or microphone access was denied. Please allow access in your browser settings and try again.",
        );
      } else if (error.name === "NotFoundError") {
        setError(
          "No camera or microphone was found. Connect a device and try again.",
        );
      } else if (error.name === "NotReadableError") {
        setError(
          "Your camera or microphone is already being used by another application.",
        );
      } else {
        setError(
          "Could not access your camera or microphone. Please check your device settings.",
        );
      }

      return null;
    }
  }, []);

  const handleIceCandidate = useCallback(async ({ candidate }) => {
    const peerConnection = peerConnectionRef.current;
    if (!peerConnection) {
      return;
    }

    if (!peerConnection.remoteDescription) {
      pendingCandidatesRef.current.push(candidate);
      console.log("Queued ICE candidate");
      return;
    }

    try {
      await peerConnection.addIceCandidate(candidate);
      console.log("Added ICE candidate");
    } catch (error) {
      console.error("Failed to add ICE candidate", error);
    }
  }, []);

  const createOffer = useCallback(async () => {
    const peerConnection = peerConnectionRef.current;
    if (!peerConnection) {
      return;
    }

    try {
      const offer = await peerConnection.createOffer();
      await peerConnection.setLocalDescription(offer);

      socket.emit("offer", {
        offer,
        roomId: ROOM_ID,
      });
    } catch (error) {
      console.error("Failed to create offer", error);
    }
  }, []);

  const toggleMute = useCallback(() => {
    const stream = localStreamRef.current;

    if (!stream) return;
    const audioTracks = stream.getAudioTracks();

    if (audioTracks.length === 0) return;

    const enabled = !audioTracks[0].enabled;

    audioTracks.forEach((track) => {
      track.enabled = enabled;
    });

    setIsMuted(!enabled);
  }, []);

  const toggleCamera = useCallback(() => {
    const stream = localStreamRef.current;

    if (!stream) {
      return;
    }

    const videoTracks = stream.getVideoTracks();

    if (videoTracks.length === 0) {
      return;
    }

    const enabled = !videoTracks[0].enabled;

    videoTracks.forEach((track) => {
      track.enabled = enabled;
    });

    setIsCameraOff(!enabled);
  }, []);

  const handleOffer = useCallback(async ({ offer }) => {
    console.log("Received offer:", offer);

    const peerConnection = peerConnectionRef.current;

    if (!peerConnection) {
      console.error("Peer connection does not exist");

      return;
    }

    if (!offer) {
      console.error("Offer is missing");

      return;
    }

    console.log("Offer type:", offer.type);

    console.log("Offer SDP:", offer.sdp);
    try {
      await peerConnection.setRemoteDescription(
        new RTCSessionDescription(offer),
      );
      for (const candidate of pendingCandidatesRef.current) {
        await peerConnection.addIceCandidate(candidate);
      }

      pendingCandidatesRef.current = [];

      const answer = await peerConnection.createAnswer();
      await peerConnection.setLocalDescription(answer);

      socket.emit("answer", {
        answer,
        roomId: ROOM_ID,
      });
    } catch (error) {
      console.error("Failed to create answer", error);
    }
  }, []);

  const handleAnswer = useCallback(async ({ answer }) => {
    const peerConnection = peerConnectionRef.current;
    if (!peerConnection) {
      return;
    }

    try {
      await peerConnection.setRemoteDescription(
        new RTCSessionDescription(answer),
      );
      console.log("Set remote description");
    } catch (error) {
      console.error("Failed to handle answer", error);
    }
  }, []);

  const joinRoom = useCallback(async () => {
    if (peerConnectionRef.current) {
      console.log("Already connected or connecting");
      return;
    }

    setError("");

    const stream = await initializeMedia();

    if (!stream) {
      console.error("Failed to initialize media");
      return;
    }

    const peerConnection = createPeerConnection();
    addLocalTracks(peerConnection, stream);
    setConnectionState("connecting");
    socket.emit("join-room", ROOM_ID);
    console.log("Joined room:", ROOM_ID);
  }, [initializeMedia, createPeerConnection, addLocalTracks]);

  const leaveRoom = useCallback(() => {
    const peerConnection = peerConnectionRef.current;

    if (peerConnection) {
      peerConnection.ontrack = null;
      peerConnection.onicecandidate = null;
      peerConnection.onconnectionstatechange = null;
      peerConnection.oniceconnectionstatechange = null;
      peerConnection.close();
      peerConnectionRef.current = null;
    }

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }

    pendingCandidatesRef.current = [];
    setLocalStream(null);
    setRemoteStream(null);
    setIsMuted(false);
    setIsCameraOff(false);
    setConnectionState("new");
    setError("");

    socket.emit("leave-room", ROOM_ID);
  }, []);

  const stopScreenShare = useCallback(async () => {
    const peerConnection = peerConnectionRef.current;
    const cameraTrack = cameraTrackRef.current;
    const screenTrack = screenTrackRef.current;

    if (!peerConnection || !cameraTrack) {
      return;
    }

    try {
      const videoSender = await peerConnection
        .getSenders()
        .find((s) => s.track?.kind === "video");

      if (!videoSender) {
        return;
      }

      await videoSender.replaceTrack(cameraTrack);

      screenTrack?.stop();
      screenTrackRef.current = null;
      setIsScreenSharing(false);
      console.log("Camera restored");
    } catch (error) {
      console.log("Failed to stop screen share", error);
    }
  }, []);

  const startScreenShare = useCallback(async () => {
    const peerConnection = peerConnectionRef.current;
    if (!peerConnection) {
      setError("You must join a call before sharing your screen.");
      return;
    }

    try {
      const screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });

      const screenTrack = screenStream.getVideoTracks()[0];

      if (!screenStream) {
        setError("Unable to access your screen.");
        return;
      }

      screenTrackRef.current = screenTrack;
      screenTrack.onended = stopScreenShare;
      const videoSender = peerConnection
        .getSenders()
        .find((sender) => sender.track?.kind === "video");

      if (!videoSender) {
        setError("Unable to find the video sender.");
        screenTrack.stop();
        return;
      }

      await videoSender.replaceTrack(screenTrack);
      setIsScreenSharing(true);
    } catch (error) {
      console.error("Failed to start screen sharing:", error);

      if (error.name === "NotAllowedError") {
        setError("Screen sharing was cancelled.");
      } else {
        setError("Unable to start screen sharing.");
      }
    }
  }, [stopScreenShare]);

  useEffect(() => {
    socket.on("offer", handleOffer);
    socket.on("answer", handleAnswer);
    socket.on("ice-candidate", handleIceCandidate);

    return () => {
      socket.off("offer", handleOffer);
      socket.off("answer", handleAnswer);
      socket.off("ice-candidate", handleIceCandidate);
    };
  }, [handleOffer, handleAnswer, handleIceCandidate]);

  useEffect(() => {
    const handlePeerJoined = async () => {
      console.log("Peer joined — creating offer");
      await createOffer();
    };

    socket.on("peer-joined", handlePeerJoined);
    return () => {
      socket.off("peer-joined", handlePeerJoined);
    };
  }, [createOffer]);

  useEffect(() => {
    const handlePeerLeft = () => {
      console.log("Peer left the room");

      const peerConnection = peerConnectionRef.current;
      peerConnection?.close();

      peerConnectionRef.current = null;
      setRemoteStream(null);
      setConnectionState("disconnected");
    };

    socket.on("peer-left", handlePeerLeft);

    return () => {
      socket.off("peer-left", handlePeerLeft);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
      }

      const peerConnection = peerConnectionRef.current;

      peerConnection?.close();

      const stream = localStreamRef.current;

      stream?.getTracks().forEach((track) => {
        track.stop();
      });
    };
  }, []);

  return {
    joinRoom,
    leaveRoom,
    toggleCamera,
    toggleMute,
    startScreenShare,
    stopScreenShare,
    logConnectionStats,
    isScreenSharing,
    isMuted,
    isCameraOff,
    localStream,
    remoteStream,
    connectionState,
    peerConnectionRef,
    error,
  };
}
