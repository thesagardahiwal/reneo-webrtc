import { useEffect, useRef, useState } from "react";
import socket from "./services/socket";
import "./App.css";

function App() {
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);

  const [error, setError] = useState("");
  const [connectionState, setConnectionState] = useState("new");
  const peerConnectionRef = useRef(null);
  const ROOM_ID = "reneo-room-001";

  function joinRoom() {
    socket.emit("join-room", ROOM_ID);
  }

  useEffect(() => {
    async function startCamera() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        });

        if (localVideoRef.current && remoteVideoRef.current) {
          localVideoRef.current.srcObject = stream;

          const peerConnection = new RTCPeerConnection({
            iceServers: [
              {
                urls: "stun:stun.1.google.com:19302",
              },
            ],
          });

          peerConnectionRef.current = peerConnection;

          peerConnection.onicecandidate = (event) => {
            if (event.candidate) {
              console.log("New ICE candidate:", event.candidate);
              socket.emit("ice-candidate", {
                roomId: ROOM_ID,
                candidate: event.candidate,
              });
            }
          };

          peerConnection.onconnectionstatechange = () => {
            console.log("Connection state:", peerConnection.connectionState);
            setConnectionState(() => peerConnection.connectionState);
          };

          peerConnection.oniceconnectionstatechange = () => {
            console.log(
              "ICE connection state:",
              peerConnection.iceConnectionState,
            );
          };

          stream.getTracks().forEach((track) => {
            peerConnection.addTrack(track, stream);
          });

          peerConnection.ontrack = (event) => {
            const [remoteStream] = event.streams;
            remoteVideoRef.current.srcObject = remoteStream;
          };

          console.log("Peer connection created.");
        }
      } catch (error) {
        console.log(error);
        setError("Unable to access camera or microphone.");
      }
    }
    startCamera();

    return () => {
      peerConnectionRef.current?.close();
      console.log("Peer connection closed.");
    };
  }, []);

  useEffect(() => {
    const handleConnect = () => {
      console.log("Connected to signaling server");
      console.log("Socket ID:", socket.id);
    };

    socket.on("connect", handleConnect);

    return () => {
      socket.off("connect", handleConnect);
    };
  }, []);

  useEffect(() => {
    const handlePeerJoined = async ({ socketId }) => {
      console.log("Peer joined:", socketId);

      const peerConnection = peerConnectionRef.current;
      if (!peerConnection) {
        console.error("Peer connection not ready");
        return;
      }

      try {
        const offer = await peerConnection.createOffer();
        console.log("Created Offer");

        await peerConnection.setLocalDescription(offer);
        console.log("Set Local Description");

        socket.emit("offer", {
          offer,
          roomId: ROOM_ID,
        });
      } catch (error) {
        console.error("Failed to create offer:", error);
      }
    };

    socket.on("peer-joined", handlePeerJoined);

    return () => {
      socket.off("peer-joined", handlePeerJoined);
    };
  }, []);

  useEffect(() => {
    const handleOffer = async ({ offer }) => {
      console.log("Received Offer");

      const peerConnection = peerConnectionRef.current;
      if (!peerConnection) {
        console.log("Peer Connection Fail.");
        return;
      }

      try {
        await peerConnection.setRemoteDescription(
          new RTCSessionDescription(offer),
        );
        console.log("Set remote description");

        const answer = await peerConnection.createAnswer();
        console.log("Created answer");

        await peerConnection.setLocalDescription(answer);
        console.log("Set local description");

        socket.emit("answer", {
          answer,
          roomId: ROOM_ID,
        });
      } catch (error) {
        console.error("Failed to handle offer:", error);
      }
    };

    socket.on("offer", handleOffer);

    return () => {
      socket.off("offer", handleOffer);
    };
  }, []);

  useEffect(() => {
    const handleAnswer = async ({ answer }) => {
      console.log("Received answer");

      const peerConnection = peerConnectionRef.current;

      if (!peerConnection) {
        console.error("Peer connection not ready");
        return;
      }

      try {
        await peerConnection.setRemoteDescription(
          new RTCSessionDescription(answer),
        );

        console.log("Set remote description");
      } catch (error) {
        console.error("Failed to handle answer:", error);
      }
    };

    socket.on("answer", handleAnswer);

    return () => {
      socket.off("answer", handleAnswer);
    };
  }, []);

  useEffect(() => {
    const handleIceCandidate = async ({ candidate }) => {
      console.log("Received ICE candidate");

      const peerConnection = peerConnectionRef.current;

      if (!peerConnection) {
        console.error("Peer connection not ready");
        return;
      }

      try {
        await peerConnection.addIceCandidate(candidate);

        console.log("Added ICE candidate");
      } catch (error) {
        console.error("Failed to add ICE candidate:", error);
      }
    };

    socket.on("ice-candidate", handleIceCandidate);

    return () => {
      socket.off("ice-candidate", handleIceCandidate);
    };
  }, []);

  return (
    <div>
      <h1>Reneo WebRTC</h1>
      <p>WebRTC call prototype</p>
      Connection: {connectionState}
      {error && <h2>{error}</h2>}
      <video
        width="320"
        height="240"
        ref={localVideoRef}
        autoPlay
        muted
        playsInline
      />
      <h2>Remote Video</h2>
      <video
        ref={remoteVideoRef}
        autoPlay
        playsInline
        width="320"
        height="240"
      />
      <button onClick={() => joinRoom()}>Join Room</button>
    </div>
  );
}

export default App;
