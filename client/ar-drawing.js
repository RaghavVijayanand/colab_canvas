/**
 * AR Drawing Module
 * Hand tracking and AR drawing using MediaPipe Hands
 */

import * as THREE from 'three';

class ARDrawing {
  constructor(canvas3D) {
    this.canvas3D = canvas3D;
    this.isActive = false;
    this.hands = null;
    this.camera = null;
    this.videoElement = null;
    this.canvasElement = null;
    this.canvasCtx = null;
    this.ws = null;
    
    // Gesture state with smoothing
    this.isPinching = false;
    this.isFist = false;
    this.lastHandPosition = null;
    this.pinchThreshold = 0.05; // Slightly looser for model complexity 1
    this.fistThreshold = 0.13;
    
    // Gesture smoothing (prevent flickering)
    this.gestureHistory = [];
    this.historySize = 5;
    this.gestureConfidenceThreshold = 0.6; // 60% of frames must agree
    
    // Calibration
    this.isCalibrated = false;
    this.calibrationPosition = null;
    this.calibrationTimeout = null;
    
    // Camera movement
    this.cameraVelocity = new THREE.Vector3(0, 0, 0);
    this.cameraMoveSpeed = 0.15;
    this.cameraDamping = 0.85;
  }

  /**
   * Set WebSocket reference for server communication
   */
  setWebSocket(ws) {
    this.ws = ws;
    console.log('AR: WebSocket connected');
  }

  /**
   * Initialize AR hand tracking
   */
  async init() {
    try {
      this.videoElement = document.getElementById('ar-video');
      this.canvasElement = document.getElementById('ar-canvas');
      this.canvasCtx = this.canvasElement.getContext('2d');
      
      // Initialize MediaPipe Hands with conservative settings
      this.hands = new Hands({
        locateFile: (file) => {
          // Use non-SIMD version to avoid WASM crashes
          if (file.includes('_simd')) {
            file = file.replace('_simd', '');
          }
          return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
        }
      });
      
      this.hands.setOptions({
        maxNumHands: 1,
        modelComplexity: 1, // Use 1 for stability (2 can cause WASM crashes)
        minDetectionConfidence: 0.6,
        minTrackingConfidence: 0.6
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
      
      // Start calibration
      this.startCalibration();
      
      // Notify server
      if (this.ws) {
        this.ws.emit('ar-start');
      }
      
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
    
    // Notify server
    if (this.ws) {
      this.ws.emit('ar-stop');
    }
    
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
   * Process hand landmarks for gestures
   */
  processHand(landmarks) {
    // Calibration check
    if (!this.isCalibrated) {
      this.calibrate(landmarks);
      return;
    }
    
    // Get key landmarks
    const indexTip = landmarks[8];
    const thumbTip = landmarks[4];
    const palmBase = landmarks[0];
    const middleTip = landmarks[12];
    const ringTip = landmarks[16];
    const pinkyTip = landmarks[20];
    
    if (!indexTip || !thumbTip || !palmBase) return;
    
    // Detect gestures (raw detection)
    const isPinchingNow = this.detectPinch(indexTip, thumbTip);
    const isFistNow = this.detectFist(landmarks);
    
    // Smooth gesture detection using history
    const smoothedGesture = this.smoothGestureDetection(isPinchingNow, isFistNow);
    
    // Get hand position relative to calibration
    const handPos = this.getRelativePosition(palmBase);
    
    if (smoothedGesture === 'fist') {
      // Closed fist = camera movement
      this.isFist = true;
      this.isPinching = false;
      this.handleCameraMovement(handPos);
      this.drawGestureIndicator('FIST - MOVE CAMERA', '#00ffff');
    } else if (smoothedGesture === 'pinch') {
      // Pinch = drawing
      this.isFist = false;
      const drawPos = this.convertTo3DPosition(indexTip);
      if (!this.isPinching) {
        this.isPinching = true;
        this.canvas3D.handleARDrawStart(drawPos);
      } else {
        this.canvas3D.handleARDrawMove(drawPos);
      }
      this.drawGestureIndicator('PINCH - DRAWING', '#00ff00');
    } else {
      // No gesture = stop drawing
      this.isFist = false;
      if (this.isPinching) {
        this.isPinching = false;
        this.canvas3D.handleARDrawEnd();
      }
      // Dampen camera movement
      this.cameraVelocity.multiplyScalar(this.cameraDamping);
      this.drawGestureIndicator('OPEN HAND - READY', '#ffffff');
    }
    
    // Apply camera movement
    this.applyCameraMovement();
  }

  /**
   * Smooth gesture detection using history buffer
   */
  smoothGestureDetection(isPinching, isFist) {
    // Determine current gesture
    let currentGesture = 'open';
    if (isFist) {
      currentGesture = 'fist';
    } else if (isPinching) {
      currentGesture = 'pinch';
    }
    
    // Add to history
    this.gestureHistory.push(currentGesture);
    if (this.gestureHistory.length > this.historySize) {
      this.gestureHistory.shift();
    }
    
    // Count occurrences
    const counts = { open: 0, pinch: 0, fist: 0 };
    for (const gesture of this.gestureHistory) {
      counts[gesture]++;
    }
    
    // Return gesture that meets confidence threshold
    const requiredCount = Math.ceil(this.gestureHistory.length * this.gestureConfidenceThreshold);
    
    if (counts.fist >= requiredCount) return 'fist';
    if (counts.pinch >= requiredCount) return 'pinch';
    if (counts.open >= requiredCount) return 'open';
    
    // If no consensus, keep current state
    return this.isFist ? 'fist' : (this.isPinching ? 'pinch' : 'open');
  }

  /**
   * Start calibration process
   */
  startCalibration() {
    this.isCalibrated = false;
    this.calibrationPosition = null;
    this.updateStatus('CALIBRATING... Hold your hand steady in center', true);
    
    // Auto-calibrate after 2 seconds
    this.calibrationTimeout = setTimeout(() => {
      if (!this.isCalibrated) {
        this.updateStatus('Calibration timeout - show your hand!', true);
      }
    }, 5000);
  }

  /**
   * Calibrate hand position
   */
  calibrate(landmarks) {
    const palmBase = landmarks[0];
    
    if (!this.calibrationPosition) {
      this.calibrationPosition = {
        x: palmBase.x,
        y: palmBase.y,
        z: palmBase.z
      };
      
      // Wait a moment to confirm stable position
      setTimeout(() => {
        if (this.calibrationPosition) {
          this.isCalibrated = true;
          this.updateStatus('CALIBRATED! Pinch=Draw, Fist=Move Camera', true);
          if (this.calibrationTimeout) {
            clearTimeout(this.calibrationTimeout);
          }
        }
      }, 1000);
    }
  }

  /**
   * Detect pinch gesture with hysteresis
   */
  detectPinch(indexTip, thumbTip) {
    const distance = Math.sqrt(
      Math.pow(indexTip.x - thumbTip.x, 2) +
      Math.pow(indexTip.y - thumbTip.y, 2) +
      Math.pow(indexTip.z - thumbTip.z, 2)
    );
    
    // Hysteresis: different thresholds for entering vs exiting
    const enterThreshold = this.pinchThreshold;
    const exitThreshold = this.pinchThreshold * 1.5; // 50% higher to exit
    
    if (this.isPinching) {
      return distance < exitThreshold;
    } else {
      return distance < enterThreshold;
    }
  }

  /**
   * Detect closed fist with hysteresis
   */
  detectFist(landmarks) {
    const palmBase = landmarks[0];
    const indexTip = landmarks[8];
    const middleTip = landmarks[12];
    const ringTip = landmarks[16];
    const pinkyTip = landmarks[20];
    
    // Check if all fingertips are close to palm
    const fingers = [indexTip, middleTip, ringTip, pinkyTip];
    let closedCount = 0;
    
    // Hysteresis: different thresholds for entering vs exiting
    const enterThreshold = this.fistThreshold;
    const exitThreshold = this.fistThreshold * 1.3;
    const threshold = this.isFist ? exitThreshold : enterThreshold;
    
    for (const finger of fingers) {
      const dist = Math.sqrt(
        Math.pow(finger.x - palmBase.x, 2) +
        Math.pow(finger.y - palmBase.y, 2) +
        Math.pow(finger.z - palmBase.z, 2)
      );
      if (dist < threshold) {
        closedCount++;
      }
    }
    
    return closedCount >= 3; // At least 3 fingers closed
  }

  /**
   * Get hand position relative to calibration
   */
  getRelativePosition(palmBase) {
    if (!this.calibrationPosition) return { x: 0, y: 0, z: 0 };
    
    return {
      x: palmBase.x - this.calibrationPosition.x,
      y: palmBase.y - this.calibrationPosition.y,
      z: palmBase.z - this.calibrationPosition.z
    };
  }

  /**
   * Handle camera movement based on hand position
   */
  handleCameraMovement(relativePos) {
    // Map hand movement to camera velocity
    // Right hand = move right (fixed inversion)
    // Up hand = move up
    // Forward hand = move forward
    
    const sensitivity = 2.0;
    
    // Fixed: removed negation on X axis so right hand = right movement
    this.cameraVelocity.x = relativePos.x * sensitivity;
    this.cameraVelocity.y = relativePos.y * sensitivity;
    this.cameraVelocity.z = relativePos.z * sensitivity * 5; // More sensitive for depth
  }

  /**
   * Apply camera movement
   */
  applyCameraMovement() {
    if (this.cameraVelocity.length() < 0.001) return;
    
    const camera = this.canvas3D.camera;
    
    // Move camera in world space
    camera.position.x += this.cameraVelocity.x * this.cameraMoveSpeed;
    camera.position.y += this.cameraVelocity.y * this.cameraMoveSpeed;
    camera.position.z += this.cameraVelocity.z * this.cameraMoveSpeed;
  }

  /**
   * Draw gesture indicator on canvas
   */
  drawGestureIndicator(text, color) {
    const ctx = this.canvasCtx;
    ctx.fillStyle = color;
    ctx.font = 'bold 24px monospace';
    ctx.fillText(text, 10, 40);
  }

  /**
   * Convert 2D hand position to 3D drawing space
   */
  convertTo3DPosition(landmark) {
    // Simple mapping from normalized hand coordinates to 3D space
    // X: -5 to 5 (flip horizontal for mirror effect)
    // Y: -5 to 5 (flip vertical)
    // Z: -5 to 5 (depth based on z value)
    
    const x = (1 - landmark.x) * 10 - 5; // Flip X for mirror
    const y = (1 - landmark.y) * 10 - 5; // Flip Y
    const z = (landmark.z || 0) * -10;   // Scale Z for depth
    
    return new THREE.Vector3(x, y, z);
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
