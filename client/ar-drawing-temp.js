/**/**

 * AR Drawing Module - Thin Client Version * AR Drawing Module

 * Captures webcam and streams to server for MediaPipe processing * Hand tracking and AR drawing using MediaPipe Hands

 * Receives hand landmarks from server and triggers drawing */

 */

class ARDrawing {

class ARDrawing {  constructor(canvas3D) {

  constructor(canvas3D) {    this.canvas3D = canvas3D;

    this.canvas3D = canvas3D;    this.isActive = false;

    this.isActive = false;    this.hands = null;

    this.ws = null;    this.camera = null;

        this.videoElement = null;

    this.videoElement = null;    this.canvasElement = null;

    this.canvasElement = null;    this.canvasCtx = null;

    this.canvasCtx = null;    

    this.stream = null;    // Drawing state

        this.isPinching = false;

    this.captureCanvas = null;    this.lastHandPosition = null;

    this.captureCtx = null;    this.pinchThreshold = 0.05; // Distance threshold for pinch detection

    this.frameInterval = null;    

    this.frameRate = 10;    // Hand landmarks

    this.videoWidth = 640;    this.indexTip = null;

    this.videoHeight = 480;    this.thumbTip = null;

      }

    this.isPinching = false;

    this.lastHandPosition = null;  /**

    this.pinchThreshold = 0.05;   * Initialize AR hand tracking

       */

    this.lastFrameTime = 0;  async init() {

    this.frameCount = 0;    try {

  }      this.videoElement = document.getElementById('ar-video');

      this.canvasElement = document.getElementById('ar-canvas');

  setWebSocket(ws) {      this.canvasCtx = this.canvasElement.getContext('2d');

    this.ws = ws;      

    this.setupWebSocketHandlers();      // Initialize MediaPipe Hands

  }      this.hands = new Hands({

        locateFile: (file) => {

  setupWebSocketHandlers() {          return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;

    if (!this.ws) return;        }

      });

    this.ws.on('ar-ready', (data) => {      

      if (data.success) {      this.hands.setOptions({

        this.updateStatus('Server ready - streaming...');        maxNumHands: 2,

        this.startFrameCapture();        modelComplexity: 1,

      } else {        minDetectionConfidence: 0.5,

        this.updateStatus(`Server error: ${data.error}`);        minTrackingConfidence: 0.5

        this.stop();      });

      }      

    });      this.hands.onResults(this.onResults.bind(this));

      

    this.ws.on('ar-landmarks', (data) => {      this.updateStatus('Initialized', true);

      this.handleServerLandmarks(data);      return true;

    });    } catch (error) {

      console.error('Failed to initialize AR:', error);

    this.ws.on('ar-error', (data) => {      this.updateStatus('Failed to initialize', false);

      console.error('AR Error from server:', data.error);      return false;

      this.updateStatus(`Server error: ${data.error}`);    }

    });  }

  }

  /**

  async init() {   * Start webcam and hand tracking

    try {   */

      this.videoElement = document.getElementById('ar-video');  async start() {

      this.canvasElement = document.getElementById('ar-canvas');    try {

      this.canvasCtx = this.canvasElement.getContext('2d');      if (!this.hands) {

              await this.init();

      this.captureCanvas = document.createElement('canvas');      }

      this.captureCanvas.width = this.videoWidth;      

      this.captureCanvas.height = this.videoHeight;      this.updateStatus('Starting camera...', true);

      this.captureCtx = this.captureCanvas.getContext('2d');      

            // Set up camera

      this.updateStatus('Initialized');      this.camera = new Camera(this.videoElement, {

      return true;        onFrame: async () => {

    } catch (error) {          await this.hands.send({ image: this.videoElement });

      console.error('Failed to initialize AR:', error);        },

      this.updateStatus('Failed to initialize');        width: 640,

      return false;        height: 480

    }      });

  }      

      await this.camera.start();

  async start() {      

    try {      // Show AR overlay

      if (!this.videoElement) {      document.getElementById('ar-overlay').style.display = 'block';

        await this.init();      document.getElementById('start-ar-btn').style.display = 'none';

      }      document.getElementById('stop-ar-btn').style.display = 'block';

      

      if (!this.ws) {      this.isActive = true;

        this.updateStatus('WebSocket not connected');      this.updateStatus('Active - Show your hands!', true);

        return;      

      }      return true;

          } catch (error) {

      this.updateStatus('Starting webcam...');      console.error('Failed to start AR:', error);

            this.updateStatus('Camera access denied', false);

      this.stream = await navigator.mediaDevices.getUserMedia({      return false;

        video: {    }

          width: this.videoWidth,  }

          height: this.videoHeight,

          facingMode: 'user'  /**

        }   * Stop AR tracking

      });   */

        stop() {

      this.videoElement.srcObject = this.stream;    if (this.camera) {

      await this.videoElement.play();      this.camera.stop();

          }

      this.canvasElement.width = this.videoWidth;    

      this.canvasElement.height = this.videoHeight;    document.getElementById('ar-overlay').style.display = 'none';

          document.getElementById('start-ar-btn').style.display = 'block';

      document.getElementById('ar-overlay').style.display = 'block';    document.getElementById('stop-ar-btn').style.display = 'none';

      document.getElementById('start-ar-btn').style.display = 'none';    

      document.getElementById('stop-ar-btn').style.display = 'block';    this.isActive = false;

          this.isPinching = false;

      this.ws.emit('ar-start');    this.updateStatus('Stopped', false);

        }

      this.isActive = true;

      this.updateStatus('Webcam active - waiting for server...');  /**

         * Process hand tracking results

    } catch (error) {   */

      console.error('Failed to start AR:', error);  onResults(results) {

      this.updateStatus('Failed to access webcam');    if (!this.isActive) return;

      this.stop();    

    }    // Resize canvas to match video

  }    this.canvasElement.width = results.image.width;

    this.canvasElement.height = results.image.height;

  startFrameCapture() {    

    if (this.frameInterval) {    // Clear canvas

      clearInterval(this.frameInterval);    this.canvasCtx.save();

    }    this.canvasCtx.clearRect(0, 0, this.canvasElement.width, this.canvasElement.height);

    

    const intervalMs = 1000 / this.frameRate;    // Draw hand landmarks

        if (results.multiHandLandmarks) {

    this.frameInterval = setInterval(() => {      for (const landmarks of results.multiHandLandmarks) {

      this.captureAndSendFrame();        drawConnectors(this.canvasCtx, landmarks, HAND_CONNECTIONS, {

    }, intervalMs);          color: '#ff0000',

          lineWidth: 2

    this.updateStatus('Streaming to server...');        });

  }        drawLandmarks(this.canvasCtx, landmarks, {

          color: '#ff0000',

  captureAndSendFrame() {          fillColor: '#ffffff',

    if (!this.isActive || !this.videoElement || !this.ws) {          radius: 3

      return;        });

    }        

        // Process hand for drawing

    try {        this.processHand(landmarks);

      this.captureCtx.drawImage(      }

        this.videoElement,    }

        0, 0,    

        this.videoWidth,    this.canvasCtx.restore();

        this.videoHeight  }

      );

        /**

      const frameData = this.captureCanvas.toDataURL('image/jpeg', 0.6);   * Process hand landmarks for drawing

         */

      this.ws.emit('ar-frame', frameData);  processHand(landmarks) {

          // Get index finger tip (landmark 8) and thumb tip (landmark 4)

      this.frameCount++;    const indexTip = landmarks[8];

          const thumbTip = landmarks[4];

    } catch (error) {    

      console.error('Error capturing frame:', error);    if (!indexTip || !thumbTip) return;

    }    

  }    // Calculate distance between index and thumb (pinch detection)

    const distance = Math.sqrt(

  handleServerLandmarks(data) {      Math.pow(indexTip.x - thumbTip.x, 2) +

    if (!data.success || !data.landmarks) {      Math.pow(indexTip.y - thumbTip.y, 2) +

      this.clearCanvas();      Math.pow(indexTip.z - thumbTip.z, 2)

      this.drawNoHandMessage();    );

          

      if (this.isPinching) {    const isPinching = distance < this.pinchThreshold;

        this.endDrawing();    

      }    // Convert 2D hand position to 3D canvas coordinates

      return;    const handPos = this.convertTo3DPosition(indexTip);

    }    

    if (isPinching) {

    const landmarks = data.landmarks;      if (!this.isPinching) {

            // Start drawing

    this.drawHand(landmarks);        this.isPinching = true;

    this.processHand(landmarks);        this.canvas3D.handleARDrawStart(handPos);

          } else {

    const now = Date.now();        // Continue drawing

    if (now - this.lastFrameTime > 1000) {        this.canvas3D.handleARDrawMove(handPos);

      const fps = Math.round(this.frameCount * 1000 / (now - this.lastFrameTime));      }

      this.updateStatus(`Streaming (${fps} FPS) - ${data.handedness || 'Hand'} detected`);      this.lastHandPosition = handPos;

      this.frameCount = 0;    } else {

      this.lastFrameTime = now;      if (this.isPinching) {

    }        // Stop drawing

  }        this.isPinching = false;

        this.canvas3D.handleARDrawEnd();

  processHand(landmarks) {      }

    const indexTip = landmarks[8];      this.lastHandPosition = null;

    const thumbTip = landmarks[4];    }

        

    if (!indexTip || !thumbTip) return;    // Visual feedback for pinch

        if (isPinching) {

    const dx = indexTip.x - thumbTip.x;      this.drawPinchIndicator(indexTip, thumbTip);

    const dy = indexTip.y - thumbTip.y;    }

    const dz = (indexTip.z || 0) - (thumbTip.z || 0);  }

    const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);

      /**

    const isPinching = distance < this.pinchThreshold;   * Convert 2D hand position to 3D drawing space

       */

    const position = this.convertTo3DPosition(indexTip);  convertTo3DPosition(landmark) {

        // Normalize coordinates (0-1) to NDC (-1 to 1)

    this.drawPinchIndicator(indexTip, thumbTip, isPinching);    const x = (landmark.x * 2 - 1);

        const y = -(landmark.y * 2 - 1); // Flip Y axis

    if (isPinching && !this.isPinching) {    

      this.startDrawing(position);    // Use Z depth from hand tracking (normalized)

    } else if (isPinching && this.isPinching) {    const z = -landmark.z * 10; // Scale Z for better depth perception

      this.continueDrawing(position);    

    } else if (!isPinching && this.isPinching) {    // Project to 3D space at current drawing distance

      this.endDrawing();    const camera = this.canvas3D.camera;

    }    const distance = this.canvas3D.drawingDistance;

        

    this.isPinching = isPinching;    // Convert NDC to world space

    this.lastHandPosition = position;    const vector = new THREE.Vector3(x, y, -1);

  }    vector.unproject(camera);

    

  convertTo3DPosition(landmark) {    const dir = vector.sub(camera.position).normalize();

    const x = (1 - landmark.x) * 10 - 5;    const targetPos = camera.position.clone().add(dir.multiplyScalar(distance + z));

    const y = (1 - landmark.y) * 10 - 5;    

    const z = (landmark.z || 0) * -10;    return targetPos;

      }

    return { x, y, z };

  }  /**

   * Draw pinch indicator

  startDrawing(position) {   */

    this.canvas3D.handleARDrawStart(position);  drawPinchIndicator(indexTip, thumbTip) {

  }    this.canvasCtx.beginPath();

    this.canvasCtx.arc(

  continueDrawing(position) {      indexTip.x * this.canvasElement.width,

    this.canvas3D.handleARDrawMove(position);      indexTip.y * this.canvasElement.height,

  }      20,

      0,

  endDrawing() {      2 * Math.PI

    this.canvas3D.handleARDrawEnd();    );

  }    this.canvasCtx.strokeStyle = '#00ff00';

    this.canvasCtx.lineWidth = 3;

  drawHand(landmarks) {    this.canvasCtx.stroke();

    this.clearCanvas();    

        // Draw line between fingers

    const ctx = this.canvasCtx;    this.canvasCtx.beginPath();

    const width = this.canvasElement.width;    this.canvasCtx.moveTo(

    const height = this.canvasElement.height;      indexTip.x * this.canvasElement.width,

          indexTip.y * this.canvasElement.height

    ctx.strokeStyle = '#ff0000';    );

    ctx.lineWidth = 2;    this.canvasCtx.lineTo(

          thumbTip.x * this.canvasElement.width,

    const connections = [      thumbTip.y * this.canvasElement.height

      [0, 1], [1, 2], [2, 3], [3, 4],    );

      [0, 5], [5, 6], [6, 7], [7, 8],    this.canvasCtx.strokeStyle = '#00ff00';

      [0, 9], [9, 10], [10, 11], [11, 12],    this.canvasCtx.lineWidth = 2;

      [0, 13], [13, 14], [14, 15], [15, 16],    this.canvasCtx.stroke();

      [0, 17], [17, 18], [18, 19], [19, 20],  }

      [5, 9], [9, 13], [13, 17]

    ];  /**

       * Update status display

    connections.forEach(([start, end]) => {   */

      const startPoint = landmarks[start];  updateStatus(text, isActive) {

      const endPoint = landmarks[end];    const statusText = document.getElementById('ar-status-text');

          if (statusText) {

      ctx.beginPath();      statusText.textContent = text;

      ctx.moveTo(startPoint.x * width, startPoint.y * height);      statusText.style.color = isActive ? '#00ff00' : '#ff0000';

      ctx.lineTo(endPoint.x * width, endPoint.y * height);    }

      ctx.stroke();  }

    });}

    

    landmarks.forEach((landmark, index) => {export { ARDrawing };

      const x = landmark.x * width;
      const y = landmark.y * height;
      
      ctx.fillStyle = (index === 4 || index === 8) ? '#ff0000' : '#ffffff';
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, 2 * Math.PI);
      ctx.fill();
      
      if (index === 4 || index === 8) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    });
  }

  drawPinchIndicator(indexTip, thumbTip, isPinching) {
    const ctx = this.canvasCtx;
    const width = this.canvasElement.width;
    const height = this.canvasElement.height;
    
    const indexX = indexTip.x * width;
    const indexY = indexTip.y * height;
    const thumbX = thumbTip.x * width;
    const thumbY = thumbTip.y * height;
    
    ctx.strokeStyle = isPinching ? '#00ff00' : '#ffff00';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(indexX, indexY);
    ctx.lineTo(thumbX, thumbY);
    ctx.stroke();
    
    ctx.fillStyle = isPinching ? '#00ff00' : '#ffffff';
    ctx.font = '20px monospace';
    ctx.fillText(isPinching ? 'DRAWING' : 'PINCH TO DRAW', 10, 30);
  }

  drawNoHandMessage() {
    const ctx = this.canvasCtx;
    ctx.fillStyle = '#ffffff';
    ctx.font = '20px monospace';
    ctx.fillText('Show your hand to camera', 10, 30);
  }

  clearCanvas() {
    this.canvasCtx.clearRect(
      0, 0,
      this.canvasElement.width,
      this.canvasElement.height
    );
  }

  stop() {
    this.isActive = false;
    
    if (this.frameInterval) {
      clearInterval(this.frameInterval);
      this.frameInterval = null;
    }
    
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }
    
    if (this.videoElement) {
      this.videoElement.srcObject = null;
    }
    
    if (this.ws) {
      this.ws.emit('ar-stop');
    }
    
    if (this.isPinching) {
      this.endDrawing();
      this.isPinching = false;
    }
    
    document.getElementById('ar-overlay').style.display = 'none';
    document.getElementById('start-ar-btn').style.display = 'block';
    document.getElementById('stop-ar-btn').style.display = 'none';
    
    this.clearCanvas();
    this.updateStatus('Stopped');
    
    console.log('AR tracking stopped');
  }

  updateStatus(message) {
    const statusElement = document.getElementById('ar-status');
    if (statusElement) {
      statusElement.textContent = message;
    }
    console.log(`AR Status: ${message}`);
  }
}

export { ARDrawing };
