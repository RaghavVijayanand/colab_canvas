/**
 * AR Drawing Module
 * Hand tracking and AR drawing using MediaPipe Hands
 */

class ARDrawing {
  constructor(canvas3D) {
    this.canvas3D = canvas3D;
    this.isActive = false;
    this.hands = null;
    this.camera = null;
    this.videoElement = null;
    this.canvasElement = null;
    this.canvasCtx = null;
    
    // Drawing state
    this.isPinching = false;
    this.lastHandPosition = null;
    this.pinchThreshold = 0.05; // Distance threshold for pinch detection
    
    // Hand landmarks
    this.indexTip = null;
    this.thumbTip = null;
  }

  /**
   * Initialize AR hand tracking
   */
  async init() {
    try {
      this.videoElement = document.getElementById('ar-video');
      this.canvasElement = document.getElementById('ar-canvas');
      this.canvasCtx = this.canvasElement.getContext('2d');
      
      // Initialize MediaPipe Hands
      this.hands = new Hands({
        locateFile: (file) => {
          return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
        }
      });
      
      this.hands.setOptions({
        maxNumHands: 2,
        modelComplexity: 1,
        minDetectionConfidence: 0.5,
        minTrackingConfidence: 0.5
      });
      
      this.hands.onResults(this.onResults.bind(this));
      
      this.updateStatus('Initialized', true);
      return true;
    } catch (error) {
      console.error('Failed to initialize AR:', error);
      this.updateStatus('Failed to initialize', false);
      return false;
    }
  }

  /**
   * Start webcam and hand tracking
   */
  async start() {
    try {
      if (!this.hands) {
        await this.init();
      }
      
      this.updateStatus('Starting camera...', true);
      
      // Set up camera
      this.camera = new Camera(this.videoElement, {
        onFrame: async () => {
          await this.hands.send({ image: this.videoElement });
        },
        width: 640,
        height: 480
      });
      
      await this.camera.start();
      
      // Show AR overlay
      document.getElementById('ar-overlay').style.display = 'block';
      document.getElementById('start-ar-btn').style.display = 'none';
      document.getElementById('stop-ar-btn').style.display = 'block';
      
      this.isActive = true;
      this.updateStatus('Active - Show your hands!', true);
      
      return true;
    } catch (error) {
      console.error('Failed to start AR:', error);
      this.updateStatus('Camera access denied', false);
      return false;
    }
  }

  /**
   * Stop AR tracking
   */
  stop() {
    if (this.camera) {
      this.camera.stop();
    }
    
    document.getElementById('ar-overlay').style.display = 'none';
    document.getElementById('start-ar-btn').style.display = 'block';
    document.getElementById('stop-ar-btn').style.display = 'none';
    
    this.isActive = false;
    this.isPinching = false;
    this.updateStatus('Stopped', false);
  }

  /**
   * Process hand tracking results
   */
  onResults(results) {
    if (!this.isActive) return;
    
    // Resize canvas to match video
    this.canvasElement.width = results.image.width;
    this.canvasElement.height = results.image.height;
    
    // Clear canvas
    this.canvasCtx.save();
    this.canvasCtx.clearRect(0, 0, this.canvasElement.width, this.canvasElement.height);
    
    // Draw hand landmarks
    if (results.multiHandLandmarks) {
      for (const landmarks of results.multiHandLandmarks) {
        drawConnectors(this.canvasCtx, landmarks, HAND_CONNECTIONS, {
          color: '#ff0000',
          lineWidth: 2
        });
        drawLandmarks(this.canvasCtx, landmarks, {
          color: '#ff0000',
          fillColor: '#ffffff',
          radius: 3
        });
        
        // Process hand for drawing
        this.processHand(landmarks);
      }
    }
    
    this.canvasCtx.restore();
  }

  /**
   * Process hand landmarks for drawing
   */
  processHand(landmarks) {
    // Get index finger tip (landmark 8) and thumb tip (landmark 4)
    const indexTip = landmarks[8];
    const thumbTip = landmarks[4];
    
    if (!indexTip || !thumbTip) return;
    
    // Calculate distance between index and thumb (pinch detection)
    const distance = Math.sqrt(
      Math.pow(indexTip.x - thumbTip.x, 2) +
      Math.pow(indexTip.y - thumbTip.y, 2) +
      Math.pow(indexTip.z - thumbTip.z, 2)
    );
    
    const isPinching = distance < this.pinchThreshold;
    
    // Convert 2D hand position to 3D canvas coordinates
    const handPos = this.convertTo3DPosition(indexTip);
    
    if (isPinching) {
      if (!this.isPinching) {
        // Start drawing
        this.isPinching = true;
        this.canvas3D.handleARDrawStart(handPos);
      } else {
        // Continue drawing
        this.canvas3D.handleARDrawMove(handPos);
      }
      this.lastHandPosition = handPos;
    } else {
      if (this.isPinching) {
        // Stop drawing
        this.isPinching = false;
        this.canvas3D.handleARDrawEnd();
      }
      this.lastHandPosition = null;
    }
    
    // Visual feedback for pinch
    if (isPinching) {
      this.drawPinchIndicator(indexTip, thumbTip);
    }
  }

  /**
   * Convert 2D hand position to 3D drawing space
   */
  convertTo3DPosition(landmark) {
    // Normalize coordinates (0-1) to NDC (-1 to 1)
    const x = (landmark.x * 2 - 1);
    const y = -(landmark.y * 2 - 1); // Flip Y axis
    
    // Use Z depth from hand tracking (normalized)
    const z = -landmark.z * 10; // Scale Z for better depth perception
    
    // Project to 3D space at current drawing distance
    const camera = this.canvas3D.camera;
    const distance = this.canvas3D.drawingDistance;
    
    // Convert NDC to world space
    const vector = new THREE.Vector3(x, y, -1);
    vector.unproject(camera);
    
    const dir = vector.sub(camera.position).normalize();
    const targetPos = camera.position.clone().add(dir.multiplyScalar(distance + z));
    
    return targetPos;
  }

  /**
   * Draw pinch indicator
   */
  drawPinchIndicator(indexTip, thumbTip) {
    this.canvasCtx.beginPath();
    this.canvasCtx.arc(
      indexTip.x * this.canvasElement.width,
      indexTip.y * this.canvasElement.height,
      20,
      0,
      2 * Math.PI
    );
    this.canvasCtx.strokeStyle = '#00ff00';
    this.canvasCtx.lineWidth = 3;
    this.canvasCtx.stroke();
    
    // Draw line between fingers
    this.canvasCtx.beginPath();
    this.canvasCtx.moveTo(
      indexTip.x * this.canvasElement.width,
      indexTip.y * this.canvasElement.height
    );
    this.canvasCtx.lineTo(
      thumbTip.x * this.canvasElement.width,
      thumbTip.y * this.canvasElement.height
    );
    this.canvasCtx.strokeStyle = '#00ff00';
    this.canvasCtx.lineWidth = 2;
    this.canvasCtx.stroke();
  }

  /**
   * Update status display
   */
  updateStatus(text, isActive) {
    const statusText = document.getElementById('ar-status-text');
    if (statusText) {
      statusText.textContent = text;
      statusText.style.color = isActive ? '#00ff00' : '#ff0000';
    }
  }
}

export { ARDrawing };
