import { useCallback, useEffect, useRef, useState } from "react";
import socket from "../services/socket";

const ROOM_ID = "reneo-room-001";

const ICE_SERVERS = {
  iceServers: [
    {
      urls: "stun:stun.l.google.com:19302",
    },
  ],
};

export function useWebRTC() {
  const localStreamRef = useRef(null);
  const peerConnectionRef = useRef(null);
  const pendingCandidatesRef = useRef([]);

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
      console.log("Connection state:", peerConnection.connectionState);
      setConnectionState(peerConnection.connectionState);
    };

    peerConnection.onicecandidate = (event) => {
      if (!event.candidate) return;

      socket.emit("ice-candidate", {
        candidate: event.candidate,
        roomId: ROOM_ID,
      });
    };

    peerConnection.oniceconnectionstatechange = () => {
      console.log("ICE connection state:", peerConnection.iceConnectionState);
    };

    return peerConnection;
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

      localStreamRef.current = stream;
      setLocalStream(stream);

      return stream;
    } catch (error) {
      console.error("Failed to access media:", error);
      if (error.name === "NotAllowedError") {
        setError(
          "Camera or microphone permission was denied. Please allow access and try again.",
        );
      } else if (error.name === "NotFoundError") {
        setError("No camera or microphone was found on this device.");
      } else {
        setError("Unable to access your camera or microphone.");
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
    setError("");
    const stream = await initializeMedia();

    if (!stream) {
      console.error("Failed to initialize media");
      return;
    }

    const peerConnection = createPeerConnection();
    addLocalTracks(peerConnection, stream);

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

  return {
    joinRoom,
    leaveRoom,
    toggleCamera,
    toggleMute,
    isMuted,
    isCameraOff,
    localStream,
    remoteStream,
    connectionState,
    error,
  };
}
