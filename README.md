# Reneo WebRTC / Live Streaming Assessment

A small WebRTC video-call prototype for the Reneo WebRTC / Live Streaming Developer Intern assessment.

The prototype focuses on the seller ↔ buyer real-time video-call use case and implements the required WebRTC flow using browser APIs plus Socket.IO for signaling. Part B uses **B1 — Screen Sharing**.

> **Assessment scope:** The assignment asks for a working two-person WebRTC call, one Part B feature, and written architectural answers for the 10,000-viewer live-shopping scenario.

---

## 1. What I Built

### Part A — Core WebRTC Call

- Camera and microphone access
- Local video
- Remote video
- Join / leave room
- Mute / unmute microphone
- Enable / disable camera
- Hang up
- Visible connection state
- Real signaling server using Socket.IO
- STUN configuration
- Error handling for permissions, missing devices, participant departure, connectivity changes, and peer-connection failures

### Part B — B1: Screen Sharing

I selected **B1 — Screen sharing**.

The user can share their screen during an active call and return to the camera without tearing down and rebuilding the `RTCPeerConnection`.

The implementation uses:

```text
getDisplayMedia()
      ↓
screen MediaStreamTrack
      ↓
existing RTCRtpSender.replaceTrack()
      ↓
remote peer receives screen

When sharing ends, the original camera track is restored with replaceTrack().

I chose B1 because it demonstrates an important WebRTC media concept: changing the outgoing media source without unnecessarily rebuilding the WebRTC session.

⸻

2. Tech Stack

* React
* JavaScript
* WebRTC browser APIs
* Socket.IO
* Node.js / Express
* STUN
* Optional TURN support
* Vite

No WebRTC abstraction library is required for the core connection logic. The project uses the browser WebRTC APIs directly so that the signaling, SDP, ICE, and media flow remain visible and explainable.

⸻

3. Architecture
                     Signaling
                Socket.IO / WebSocket
                  ┌───────────────┐
                  │               │
                  ▼               ▼
             Browser A       Browser B
                  │               │
                  │               │
                  └──── WebRTC ───┘
                         Media
                    Audio + Video

Signaling and media are separate:
                 SIGNALING
Browser A ────────────────► Server ◄────────────── Browser B
   │                           │                         │
   │       SDP / ICE           │                         │
   └───────────────────────────┴─────────────────────────┘

                 MEDIA
Browser A ═══════════════════════════════════════► Browser B
                  WebRTC / RTP

The Socket.IO server coordinates the WebRTC negotiation but does not carry the actual audio/video stream in the normal direct-media case.

⸻

4. WebRTC Flow

Step 1 — Capture media

const stream = await navigator.mediaDevices.getUserMedia({
  video: true,
  audio: true
});

getUserMedia() asks the browser for access to the user’s camera and microphone.

The application keeps the resulting MediaStream and displays it locally.

⸻

Step 2 — Create the peer connection

const peerConnection = new RTCPeerConnection({
  iceServers: [
    {
      urls: "stun:stun.l.google.com:19302"
    }
  ]
});

RTCPeerConnection is the WebRTC object responsible for the peer-to-peer connection, media transport, ICE negotiation, and connection state.

⸻

Step 3 — Add local tracks

Each audio/video track is added to the connection:
stream.getTracks().forEach((track) => {
  peerConnection.addTrack(track, stream);
});

This makes the local media available to the outgoing WebRTC connection.

⸻

Step 4 — Offer

The peer that starts the negotiation creates an SDP offer:

const offer = await peerConnection.createOffer();
await peerConnection.setLocalDescription(offer);

The offer describes the proposed session/media capabilities.

The offer is sent to the other peer through Socket.IO.

⸻

Step 5 — Answer

The receiving peer sets the remote description:

await peerConnection.setRemoteDescription(offer);

Then creates an answer:
const answer = await peerConnection.createAnswer();
await peerConnection.setLocalDescription(answer);

The answer is sent back through the signaling server.

The first peer then calls:
await peerConnection.setRemoteDescription(answer);

At this point, both peers have exchanged the SDP needed for the session.

⸻

Step 6 — ICE candidates

WebRTC also needs to discover a network path.

peerConnection.onicecandidate = (event) => {
  if (event.candidate) {
    socket.emit("ice-candidate", {
      candidate: event.candidate
    });
  }
};

The remote peer receives the candidate and calls:

await peerConnection.addIceCandidate(candidate);

ICE can consider host, server-reflexive, and relay candidates depending on the configured infrastructure.

⸻

Step 7 — Receive remote media

peerConnection.ontrack = (event) => {
  remoteVideo.srcObject = event.streams[0];
};

The remote media is attached to the remote video element.

⸻

5. Connection State Handling

The UI exposes the connection state rather than silently logging failures.

Important states include:

Connecting
Connected
Reconnecting
Disconnected
Failed

The implementation also handles:

* Camera/microphone permission denied
* Missing camera or microphone
* Other participant leaving
* Temporary connectivity loss
* Peer connection failure

The goal is to tell the user what happened and what they can do next.

⸻

6. Screen Sharing — B1

Screen sharing uses:

const screenStream = await navigator.mediaDevices.getDisplayMedia({
  video: true,
  audio: false
});

Instead of creating another RTCPeerConnection, the existing video sender is located:

const videoSender = peerConnection
  .getSenders()
  .find((sender) => sender.track?.kind === "video");

Then:

await videoSender.replaceTrack(screenTrack);

The existing WebRTC connection stays alive.

When screen sharing ends:

await videoSender.replaceTrack(cameraTrack);

The camera returns.

The original camera track is retained so that it can be restored without rebuilding the session.

The browser’s native Stop Sharing action is also handled through:

screenTrack.onended = () => {
  stopScreenShare();
};

7. STUN and TURN

STUN helps a peer discover the public-facing network address that can be used during ICE negotiation.

TURN is a fallback relay for cases where direct connectivity cannot be established because of NAT, firewall, restrictive networks, or similar conditions.

Conceptually:

Direct path:

Browser A ───────────────── Browser B


Relay path:

Browser A ─────── TURN ─────── Browser B

TURN carries media traffic when used, so it has a bandwidth/infrastructure cost that a STUN server does not have in the same way.

For production, TURN credentials should be temporary and generated securely rather than shipping permanent credentials in frontend code.

10. Testing Checklist

Core call

* Camera access
* Microphone access
* Local video
* Remote video
* Join room
* Leave room
* Mute/unmute
* Camera on/off
* Hang up
* Connection status
* Socket.IO signaling
* ICE candidate exchange
* STUN configured

Screen sharing

* Start screen share
* Remote peer receives screen
* Existing peer connection remains alive
* Stop screen sharing
* Camera returns
* Browser-native Stop Sharing is handled
* Cancelling screen selection does not terminate the call

⸻

11. Known Limitations

This is an internship assessment prototype rather than a production-grade media platform.

Potential next steps include:

* Production TURN deployment with short-lived credentials
* More robust ICE restart/reconnection handling
* Automated WebRTC integration tests
* getStats()-based connection-quality metrics
* Better device selection and switching
* Authentication/authorization
* More comprehensive observability
* Horizontal scaling of signaling infrastructure
* Production media infrastructure for large-scale live streaming

If a feature is not fully implemented, it is intentionally documented rather than presented as production-ready.

⸻

12. Part C

The detailed written answers are in:

ANSWERS.md

They cover:

* C1 — NAT/network differences and WebRTC connectivity
* C2 — TURN role, deployment, security and cost
* C3 — ICE restart and triggers
* C4 — 10,000-viewer live-shopping architecture

⸻

13. AI Assistance

AI assistants were used during development as a learning and coding aid.

I used AI to:

* understand WebRTC concepts
* reason about signaling and ICE
* debug implementation issues
* review architecture
* improve error handling
* discuss scalability trade-offs
* help structure documentation

I reviewed and tested the implementation and focused on understanding the WebRTC APIs and the reasoning behind the architecture rather than submitting code I could not explain.

⸻

14. Assessment Alignment

The project is intentionally focused on the assessment’s evaluation areas:
WebRTC understanding
        ↓
Signaling + SDP + ICE + media

Failure handling
        ↓
Connection states + user-facing errors

Code quality
        ↓
Separated media/signaling responsibilities

Architecture reasoning
        ↓
STUN/TURN + P2P/SFU/MCU + HLS/LL-HLS

Ability to explain
        ↓
README + ANSWERS.md + code walkthrough

```
