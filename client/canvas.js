/**
 * 3D Canvas Drawing Manager
 * Handles all 3D drawing operations using Three.js
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

class Canvas3D {
  constructor(containerId) {
    this.container = document.getElementById(containerId);
    
    // Drawing mode (2D, 3D, or AR)
    this.drawingMode = '3d'; // '2d', '3d', or 'ar'
    
    // Drawing state
    this.isDrawing = false;
    this.currentTool = 'brush';
    this.currentColor = '#000000';
    this.brushSize = 0.3;
    this.currentStroke = [];
    this.drawingObjects = new Map(); // Store all drawn objects
    this.tempLine = null; // Temporary line while drawing
    
    // AR drawing state
    this.isARDrawing = false;
    this.arStroke = [];
    
    // Selection
    this.selectedObjects = [];
    this.selectionBox = null;
    
    // Symmetry
    this.symmetryEnabled = false;
    this.symmetryAxis = 'x'; // 'x', 'y', or 'z'
    
    // Material settings
    this.materialMetalness = 0;
    this.materialRoughness = 0.5;
    this.materialEmissive = 0;
    
    // 3D scene setup
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.controls = null;
    this.grid = null;
    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2();
    this.drawingPlane = null;
    this.drawingDistance = 5; // Distance from camera where drawing occurs
    
    // First-person flight controls
    this.moveSpeed = 0.1;
    this.lookSpeed = 0.002;
    this.keys = {
      w: false,
      a: false,
      s: false,
      d: false,
      shift: false,
      space: false
    };
    this.isMiddleMouseDown = false;
    this.lastMouseX = 0;
    this.lastMouseY = 0;
    this.pitch = 0; // Up/down rotation
    this.yaw = 0;   // Left/right rotation
    
    // Performance
    this.lastFrameTime = 0;
    this.fps = 0;
    
    // User cursors in 3D
    this.userCursors = new Map();
    
    // Initialize
    this.init3DScene();
    this.setupEventListeners();
    this.startRenderLoop();
  }

  /**
   * Initialize Three.js scene
   */
  init3DScene() {
    // Scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xf0f0f0);
    
    // Camera
    this.camera = new THREE.PerspectiveCamera(
      75,
      this.container.clientWidth / this.container.clientHeight,
      0.1,
      1000
    );
    this.camera.position.set(0, 5, 10);
    this.camera.lookAt(0, 0, 0);
    
    // Renderer
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.container.appendChild(this.renderer.domElement);
    
    // Orbit Controls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.enabled = false; // Disable orbit controls, we'll use custom flight controls
    this.controls.mouseButtons = {
      LEFT: null, // Disable left click for orbit
      MIDDLE: null, // Disable middle for orbit (we'll use for flight)
      RIGHT: THREE.MOUSE.ROTATE
    };
    
    // Store initial camera orientation
    this.pitch = 0;
    this.yaw = Math.PI; // Start facing forward
    
    // Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    this.scene.add(ambientLight);
    
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(10, 10, 10);
    this.scene.add(directionalLight);
    
    // Grid
    this.grid = new THREE.GridHelper(20, 20, 0x888888, 0xcccccc);
    this.scene.add(this.grid);
    
    // Create a dynamic drawing plane that follows camera orientation (for 3D mode)
    const planeGeometry3D = new THREE.PlaneGeometry(100, 100);
    const planeMaterial3D = new THREE.MeshBasicMaterial({
      visible: false,
      side: THREE.DoubleSide
    });
    this.drawingPlane3D = new THREE.Mesh(planeGeometry3D, planeMaterial3D);
    
    // Create a fixed horizontal drawing plane (for 2D mode)
    const planeGeometry2D = new THREE.PlaneGeometry(100, 100);
    const planeMaterial2D = new THREE.MeshBasicMaterial({
      visible: false,
      side: THREE.DoubleSide
    });
    this.drawingPlane2D = new THREE.Mesh(planeGeometry2D, planeMaterial2D);
    this.drawingPlane2D.rotation.x = -Math.PI / 2; // Horizontal
    this.scene.add(this.drawingPlane2D);
    
    // Reference to active drawing plane
    this.drawingPlane = this.drawingPlane3D; // Start in 3D mode
    
    // Axes helper
    const axesHelper = new THREE.AxesHelper(5);
    this.scene.add(axesHelper);
  }

  /**
   * Setup event listeners
   */
  setupEventListeners() {
    const canvas = this.renderer.domElement;
    
    // COMPLETELY disable OrbitControls
    this.controls.enabled = false;
    this.controls.enableRotate = false;
    this.controls.enablePan = false;
    this.controls.enableZoom = false;
    
    // Use pointer events for better compatibility
    canvas.addEventListener('pointerdown', this.handleMouseDown.bind(this));
    canvas.addEventListener('pointermove', this.handleMouseMove.bind(this));
    canvas.addEventListener('pointerup', this.handleMouseUp.bind(this));
    canvas.addEventListener('pointerleave', this.handleMouseUp.bind(this)); // Handle mouse leaving canvas
    canvas.addEventListener('wheel', this.handleWheel.bind(this), { passive: false });
    
    // Prevent default behaviors
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 1) e.preventDefault(); // Prevent middle click scroll
    });
    
    // Make canvas focusable for keyboard events
    canvas.tabIndex = 1;
    canvas.style.outline = 'none';
    
    // Keyboard events for flight controls
    window.addEventListener('keydown', this.handleKeyDown.bind(this));
    window.addEventListener('keyup', this.handleKeyUp.bind(this));
    
    // Window resize
    window.addEventListener('resize', this.handleResize.bind(this));
  }

  /**
   * Get 3D position from mouse - projects at fixed distance from camera
   */
  get3DPosition(event) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    
    // Update drawing plane based on mode
    this.updateDrawingPlane();
    
    this.raycaster.setFromCamera(this.mouse, this.camera);
    
    // In 3D mode, try to intersect with existing drawn objects for surface drawing
    if (this.drawingMode === '3d') {
      const drawnObjects = this.scene.children.filter(child => 
        child.geometry && 
        (child.geometry.type === 'SphereGeometry' || 
         child.geometry.type === 'BoxGeometry' ||
         child.geometry.type === 'CylinderGeometry')
      );
      
      if (drawnObjects.length > 0) {
        const objectIntersects = this.raycaster.intersectObjects(drawnObjects);
        if (objectIntersects.length > 0) {
          return objectIntersects[0].point;
        }
      }
    }
    
    // Use the active drawing plane
    const intersects = this.raycaster.intersectObject(this.drawingPlane);
    if (intersects.length > 0) {
      return intersects[0].point;
    }
    
    // Fallback: project directly in front of camera
    const direction = new THREE.Vector3();
    this.camera.getWorldDirection(direction);
    return this.camera.position.clone().add(direction.multiplyScalar(this.drawingDistance));
  }

  /**
   * Update drawing plane based on current mode
   */
  updateDrawingPlane() {
    if (this.drawingMode === '3d') {
      // In 3D mode: position plane at fixed distance in front of camera
      const direction = new THREE.Vector3();
      this.camera.getWorldDirection(direction);
      this.drawingPlane3D.position.copy(this.camera.position).add(direction.multiplyScalar(this.drawingDistance));
      
      // Make plane face the camera
      this.drawingPlane3D.quaternion.copy(this.camera.quaternion);
    }
    // In 2D mode, the plane stays fixed horizontally (already set in init)
  }

  /**
   * Mouse down handler
   */
  handleMouseDown(event) {
    if (event.button === 0) { // Left click
      if (this.currentTool === 'select') {
        // Selection mode - check for object intersection
        this.handleSelection(event);
      } else {
        // Drawing mode
        this.isDrawing = true;
        const pos = this.get3DPosition(event);
        if (pos) {
          this.startStroke(pos);
        }
      }
    } else if (event.button === 1) { // Middle mouse button for flight controls
      this.isMiddleMouseDown = true;
      this.lastMouseX = event.clientX;
      this.lastMouseY = event.clientY;
      event.preventDefault(); // Prevent default middle click behavior
    }
  }

  /**
   * Mouse move handler
   */
  handleMouseMove(event) {
    const pos = this.get3DPosition(event);
    
    // Flight controls - mouse look with middle button
    if (this.isMiddleMouseDown) {
      const deltaX = event.clientX - this.lastMouseX;
      const deltaY = event.clientY - this.lastMouseY;
      
      this.yaw -= deltaX * this.lookSpeed;
      this.pitch -= deltaY * this.lookSpeed;
      
      // Clamp pitch to avoid gimbal lock
      this.pitch = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, this.pitch));
      
      this.lastMouseX = event.clientX;
      this.lastMouseY = event.clientY;
      
      this.updateCameraRotation();
    }
    
    // Emit cursor position
    if (pos && this.onCursorMove) {
      this.onCursorMove(pos);
    }
    
    if (this.isDrawing && pos) {
      this.continueStroke(pos);
    }
  }

  /**
   * Mouse up handler
   */
  handleMouseUp(event) {
    if (event.button === 0 && this.isDrawing) {
      this.endStroke();
    }
    this.isDrawing = false;
    
    // Middle mouse button for flight controls
    if (event.button === 1) {
      this.isMiddleMouseDown = false;
    }
  }

  /**
   * Handle keyboard down for flight controls
   */
  handleKeyDown(event) {
    if (!event || !event.key) return;
    const key = event.key.toLowerCase();
    if (key === 'w') this.keys.w = true;
    if (key === 'a') this.keys.a = true;
    if (key === 's') this.keys.s = true;
    if (key === 'd') this.keys.d = true;
    if (key === 'shift') this.keys.shift = true;
    if (key === ' ') {
      this.keys.space = true;
      event.preventDefault(); // Prevent page scroll
    }
    
    // Delete selected objects
    if (key === 'delete' || key === 'backspace') {
      if (this.selectedObjects.length > 0) {
        this.deleteSelected();
        event.preventDefault();
      }
    }
  }

  /**
   * Handle keyboard up for flight controls
   */
  handleKeyUp(event) {
    if (!event || !event.key) return;
    const key = event.key.toLowerCase();
    if (key === 'w') this.keys.w = false;
    if (key === 'a') this.keys.a = false;
    if (key === 's') this.keys.s = false;
    if (key === 'd') this.keys.d = false;
    if (key === 'shift') this.keys.shift = false;
    if (key === ' ') this.keys.space = false;
  }

  /**
   * Wheel handler for adjusting drawing distance
   */
  handleWheel(event) {
    // Ctrl + Wheel: Adjust drawing distance
    if (event.ctrlKey) {
      event.preventDefault();
      const delta = event.deltaY > 0 ? 0.5 : -0.5;
      this.drawingDistance = Math.max(1, Math.min(20, this.drawingDistance + delta));
      
      // Update UI slider if it exists
      const slider = document.getElementById('drawing-distance');
      const valueDisplay = document.getElementById('distance-value');
      if (slider) slider.value = this.drawingDistance;
      if (valueDisplay) valueDisplay.textContent = this.drawingDistance.toFixed(1);
    }
  }

  /**
   * Handle resize
   */
  handleResize() {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  /**
   * Handle object selection
   */
  handleSelection(event) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    
    this.raycaster.setFromCamera(this.mouse, this.camera);
    
    // Get all drawable objects
    const drawableObjects = this.scene.children.filter(child => 
      child.geometry && 
      (child.geometry.type === 'SphereGeometry' || 
       child.geometry.type === 'BoxGeometry' ||
       child.geometry.type === 'CylinderGeometry')
    );
    
    const intersects = this.raycaster.intersectObjects(drawableObjects);
    
    if (intersects.length > 0) {
      const object = intersects[0].object;
      
      // Toggle selection with Shift key
      if (event.shiftKey) {
        const index = this.selectedObjects.indexOf(object);
        if (index > -1) {
          this.selectedObjects.splice(index, 1);
          this.unhighlightObject(object);
        } else {
          this.selectedObjects.push(object);
          this.highlightObject(object);
        }
      } else {
        // Clear previous selection
        this.clearSelection();
        this.selectedObjects.push(object);
        this.highlightObject(object);
      }
    } else {
      // Clicked on empty space - clear selection
      this.clearSelection();
    }
  }

  /**
   * Highlight selected object
   */
  highlightObject(object) {
    object.userData.originalMaterial = object.material;
    object.material = object.material.clone();
    object.material.emissive = new THREE.Color(0xff0000);
    object.material.emissiveIntensity = 0.5;
  }

  /**
   * Remove highlight from object
   */
  unhighlightObject(object) {
    if (object.userData.originalMaterial) {
      object.material = object.userData.originalMaterial;
      delete object.userData.originalMaterial;
    }
  }

  /**
   * Clear all selections
   */
  clearSelection() {
    this.selectedObjects.forEach(obj => this.unhighlightObject(obj));
    this.selectedObjects = [];
  }

  /**
   * Delete selected objects
   */
  deleteSelected() {
    this.selectedObjects.forEach(obj => {
      this.scene.remove(obj);
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) obj.material.dispose();
    });
    this.selectedObjects = [];
    console.log('Deleted selected objects');
  }

  /**
   * Create mirrored object for symmetry
   */
  createSymmetricObject(obj, position) {
    if (!this.symmetryEnabled) return;
    
    const mirrorPos = position.clone();
    
    // Mirror based on axis
    if (this.symmetryAxis === 'x') {
      mirrorPos.x = -mirrorPos.x;
    } else if (this.symmetryAxis === 'y') {
      mirrorPos.y = -mirrorPos.y;
    } else if (this.symmetryAxis === 'z') {
      mirrorPos.z = -mirrorPos.z;
    }
    
    // Clone the object
    const mirrorObj = obj.clone();
    mirrorObj.position.copy(mirrorPos);
    this.scene.add(mirrorObj);
  }

  /**
   * Start a new stroke
   */
  startStroke(pos) {
    this.currentStroke = [pos.clone()];
    
    if (this.currentTool === 'brush') {
      // Create initial sphere
      const geometry = new THREE.SphereGeometry(this.brushSize, 8, 8);
      const material = this.createMaterial();
      const sphere = new THREE.Mesh(geometry, material);
      sphere.position.copy(pos);
      this.scene.add(sphere);
      
      // Symmetry
      if (this.symmetryEnabled) {
        this.createSymmetricObject(sphere, pos);
      }
      
      this.tempLine = new THREE.Group();
      this.tempLine.add(sphere);
      this.scene.add(this.tempLine);
    } else if (this.currentTool === 'sphere') {
      // Add sphere at position
      const geometry = new THREE.SphereGeometry(this.brushSize * 2, 16, 16);
      const material = this.createMaterial();
      const sphere = new THREE.Mesh(geometry, material);
      sphere.position.copy(pos);
      this.scene.add(sphere);
      
      // Symmetry
      if (this.symmetryEnabled) {
        this.createSymmetricObject(sphere, pos);
      }
      
      this.tempLine = sphere;
    } else if (this.currentTool === 'cube') {
      // Add cube at position
      const size = this.brushSize * 2;
      const geometry = new THREE.BoxGeometry(size, size, size);
      const material = this.createMaterial();
      const cube = new THREE.Mesh(geometry, material);
      cube.position.copy(pos);
      this.scene.add(cube);
      
      // Symmetry
      if (this.symmetryEnabled) {
        this.createSymmetricObject(cube, pos);
      }
      
      this.tempLine = cube;
    }
    
    // Emit draw event
    if (this.onDraw) {
      this.onDraw({
        type: 'start',
        tool: this.currentTool,
        color: this.currentColor,
        brushSize: this.brushSize,
        point: { x: pos.x, y: pos.y, z: pos.z }
      });
    }
  }

  /**
   * Create material with current settings
   */
  createMaterial() {
    const material = new THREE.MeshStandardMaterial({
      color: this.currentColor,
      metalness: this.materialMetalness,
      roughness: this.materialRoughness,
      emissive: new THREE.Color(this.currentColor),
      emissiveIntensity: this.materialEmissive
    });
    return material;
  }

  /**
   * Continue current stroke
   */
  continueStroke(pos) {
    if (this.currentStroke.length === 0) return;
    
    this.currentStroke.push(pos.clone());
    
    if (this.currentTool === 'brush') {
      // Add sphere at new position
      const geometry = new THREE.SphereGeometry(this.brushSize, 8, 8);
      const material = this.createMaterial();
      const sphere = new THREE.Mesh(geometry, material);
      sphere.position.copy(pos);
      this.tempLine.add(sphere);
      
      // Symmetry
      if (this.symmetryEnabled) {
        this.createSymmetricObject(sphere, pos);
      }
      
      // Add connecting cylinder
      const lastPos = this.currentStroke[this.currentStroke.length - 2];
      const direction = new THREE.Vector3().subVectors(pos, lastPos);
      const distance = direction.length();
      
      if (distance > 0.01) {
        const cylinder = new THREE.Mesh(
          new THREE.CylinderGeometry(this.brushSize, this.brushSize, distance, 8),
          material
        );
        cylinder.position.copy(lastPos).add(direction.multiplyScalar(0.5));
        cylinder.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          direction.normalize()
        );
        this.tempLine.add(cylinder);
        
        // Symmetry for cylinder
        if (this.symmetryEnabled) {
          this.createSymmetricObject(cylinder, cylinder.position);
        }
      }
    }
    
    // Emit draw event
    if (this.onDraw) {
      this.onDraw({
        type: 'continue',
        point: { x: pos.x, y: pos.y, z: pos.z }
      });
    }
  }

  /**
   * End current stroke
   */
  endStroke() {
    if (this.currentStroke.length === 0) return;
    
    // Emit stroke complete
    if (this.onStrokeComplete) {
      this.onStrokeComplete({
        tool: this.currentTool,
        color: this.currentColor,
        brushSize: this.brushSize,
        points: this.currentStroke.map(p => ({ x: p.x, y: p.y, z: p.z }))
      });
    }
    
    this.currentStroke = [];
    this.tempLine = null;
  }

  /**
   * Draw a complete stroke (from history or other users)
   */
  drawStroke(strokeData, objectId) {
    if (!strokeData.points || strokeData.points.length === 0) return;
    
    const group = new THREE.Group();
    group.userData.strokeId = objectId;
    
    if (strokeData.tool === 'brush') {
      const material = new THREE.MeshStandardMaterial({ color: strokeData.color });
      
      strokeData.points.forEach((point, i) => {
        // Add sphere at each point
        const geometry = new THREE.SphereGeometry(strokeData.brushSize, 8, 8);
        const sphere = new THREE.Mesh(geometry, material);
        sphere.position.set(point.x, point.y, point.z);
        group.add(sphere);
        
        // Add connecting cylinder
        if (i > 0) {
          const lastPoint = strokeData.points[i - 1];
          const direction = new THREE.Vector3(
            point.x - lastPoint.x,
            point.y - lastPoint.y,
            point.z - lastPoint.z
          );
          const distance = direction.length();
          
          if (distance > 0.01) {
            const cylinder = new THREE.Mesh(
              new THREE.CylinderGeometry(strokeData.brushSize, strokeData.brushSize, distance, 8),
              material
            );
            const midPoint = new THREE.Vector3(
              (point.x + lastPoint.x) / 2,
              (point.y + lastPoint.y) / 2,
              (point.z + lastPoint.z) / 2
            );
            cylinder.position.copy(midPoint);
            cylinder.quaternion.setFromUnitVectors(
              new THREE.Vector3(0, 1, 0),
              direction.normalize()
            );
            group.add(cylinder);
          }
        }
      });
    } else if (strokeData.tool === 'sphere') {
      const point = strokeData.points[0];
      const geometry = new THREE.SphereGeometry(strokeData.brushSize * 2, 16, 16);
      const material = new THREE.MeshStandardMaterial({ color: strokeData.color });
      const sphere = new THREE.Mesh(geometry, material);
      sphere.position.set(point.x, point.y, point.z);
      group.add(sphere);
    } else if (strokeData.tool === 'cube') {
      const point = strokeData.points[0];
      const size = strokeData.brushSize * 2;
      const geometry = new THREE.BoxGeometry(size, size, size);
      const material = new THREE.MeshStandardMaterial({ color: strokeData.color });
      const cube = new THREE.Mesh(geometry, material);
      cube.position.set(point.x, point.y, point.z);
      group.add(cube);
    }
    
    this.scene.add(group);
    this.drawingObjects.set(objectId, group);
  }

  /**
   * Draw real-time point from remote user
   */
  drawRealtimePoint(data, userId) {
    if (data.type === 'start') {
      // Remove old temp object
      if (this.drawingObjects.has(`temp_${userId}`)) {
        this.scene.remove(this.drawingObjects.get(`temp_${userId}`));
        this.drawingObjects.delete(`temp_${userId}`);
      }
      
      const group = new THREE.Group();
      const material = new THREE.MeshStandardMaterial({ color: data.color });
      
      if (data.tool === 'brush') {
        const geometry = new THREE.SphereGeometry(data.brushSize, 8, 8);
        const sphere = new THREE.Mesh(geometry, material);
        sphere.position.set(data.point.x, data.point.y, data.point.z);
        group.add(sphere);
      } else if (data.tool === 'sphere') {
        const geometry = new THREE.SphereGeometry(data.brushSize * 2, 16, 16);
        const sphere = new THREE.Mesh(geometry, material);
        sphere.position.set(data.point.x, data.point.y, data.point.z);
        group.add(sphere);
      } else if (data.tool === 'cube') {
        const size = data.brushSize * 2;
        const geometry = new THREE.BoxGeometry(size, size, size);
        const cube = new THREE.Mesh(geometry, material);
        cube.position.set(data.point.x, data.point.y, data.point.z);
        group.add(cube);
      }
      
      this.scene.add(group);
      this.drawingObjects.set(`temp_${userId}`, group);
      
      // Store last point for this user
      if (!this.drawingObjects.has(`lastPoint_${userId}`)) {
        this.drawingObjects.set(`lastPoint_${userId}`, {});
      }
      this.drawingObjects.get(`lastPoint_${userId}`).last = data.point;
      this.drawingObjects.get(`lastPoint_${userId}`).tool = data.tool;
      this.drawingObjects.get(`lastPoint_${userId}`).color = data.color;
      this.drawingObjects.get(`lastPoint_${userId}`).brushSize = data.brushSize;
      
    } else if (data.type === 'continue' && data.point) {
      const tempGroup = this.drawingObjects.get(`temp_${userId}`);
      const userData = this.drawingObjects.get(`lastPoint_${userId}`);
      
      if (tempGroup && userData && userData.tool === 'brush') {
        const material = new THREE.MeshStandardMaterial({ color: userData.color });
        
        // Add sphere
        const geometry = new THREE.SphereGeometry(userData.brushSize, 8, 8);
        const sphere = new THREE.Mesh(geometry, material);
        sphere.position.set(data.point.x, data.point.y, data.point.z);
        tempGroup.add(sphere);
        
        // Add cylinder
        if (userData.last) {
          const direction = new THREE.Vector3(
            data.point.x - userData.last.x,
            data.point.y - userData.last.y,
            data.point.z - userData.last.z
          );
          const distance = direction.length();
          
          if (distance > 0.01) {
            const cylinder = new THREE.Mesh(
              new THREE.CylinderGeometry(userData.brushSize, userData.brushSize, distance, 8),
              material
            );
            const midPoint = new THREE.Vector3(
              (data.point.x + userData.last.x) / 2,
              (data.point.y + userData.last.y) / 2,
              (data.point.z + userData.last.z) / 2
            );
            cylinder.position.copy(midPoint);
            cylinder.quaternion.setFromUnitVectors(
              new THREE.Vector3(0, 1, 0),
              direction.normalize()
            );
            tempGroup.add(cylinder);
          }
        }
        
        userData.last = data.point;
      }
    }
  }

  /**
   * Clear the scene
   */
  clearScene() {
    this.drawingObjects.forEach(obj => {
      this.scene.remove(obj);
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) obj.material.dispose();
    });
    this.drawingObjects.clear();
  }

  /**
   * Redraw from history
   */
  redrawFromHistory(operations) {
    this.clearScene();
    
    operations.forEach(operation => {
      if (operation.type === 'stroke') {
        this.drawStroke(operation, operation.id);
      }
    });
  }

  /**
   * Draw user cursor in 3D
   */
  drawCursor(userId, username, position, color) {
    if (!this.userCursors.has(userId)) {
      // Create cursor group
      const group = new THREE.Group();
      
      // Cursor sphere
      const geometry = new THREE.SphereGeometry(0.2, 8, 8);
      const material = new THREE.MeshBasicMaterial({ color: color });
      const sphere = new THREE.Mesh(geometry, material);
      group.add(sphere);
      
      // Create text sprite (simplified)
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 64;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = color;
      ctx.font = 'Bold 40px Arial';
      ctx.fillText(username, 10, 45);
      
      const texture = new THREE.CanvasTexture(canvas);
      const spriteMaterial = new THREE.SpriteMaterial({ map: texture });
      const sprite = new THREE.Sprite(spriteMaterial);
      sprite.scale.set(2, 0.5, 1);
      sprite.position.y = 0.5;
      group.add(sprite);
      
      this.scene.add(group);
      this.userCursors.set(userId, group);
    }
    
    const cursor = this.userCursors.get(userId);
    cursor.position.set(position.x, position.y, position.z);
  }

  /**
   * Remove user cursor
   */
  removeCursor(userId) {
    if (this.userCursors.has(userId)) {
      const cursor = this.userCursors.get(userId);
      this.scene.remove(cursor);
      this.userCursors.delete(userId);
    }
  }

  /**
   * Reset camera view
   */
  resetView() {
    this.camera.position.set(0, 5, 10);
    this.camera.lookAt(0, 0, 0);
    this.controls.reset();
  }

  /**
   * Toggle grid
   */
  toggleGrid() {
    this.grid.visible = !this.grid.visible;
  }

  /**
   * Update camera rotation based on pitch and yaw
   */
  updateCameraRotation() {
    // Create rotation quaternion from pitch and yaw
    const pitchQuat = new THREE.Quaternion();
    pitchQuat.setFromAxisAngle(new THREE.Vector3(1, 0, 0), this.pitch);
    
    const yawQuat = new THREE.Quaternion();
    yawQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
    
    this.camera.quaternion.copy(yawQuat).multiply(pitchQuat);
  }

  /**
   * Update flight controls (WASD movement)
   */
  updateFlightControls() {
    if (!this.isMiddleMouseDown && 
        !this.keys.w && !this.keys.a && !this.keys.s && !this.keys.d && 
        !this.keys.shift && !this.keys.space) {
      return; // No flight input, skip
    }
    
    const speed = this.moveSpeed;
    const direction = new THREE.Vector3();
    const right = new THREE.Vector3();
    
    // Get camera forward direction (on XZ plane for horizontal movement)
    this.camera.getWorldDirection(direction);
    
    // Calculate right vector
    right.crossVectors(this.camera.up, direction).normalize();
    
    // WASD movement
    const moveVector = new THREE.Vector3();
    
    if (this.keys.w) {
      moveVector.add(direction.clone().multiplyScalar(speed));
    }
    if (this.keys.s) {
      moveVector.add(direction.clone().multiplyScalar(-speed));
    }
    if (this.keys.a) {
      moveVector.add(right.clone().multiplyScalar(speed));
    }
    if (this.keys.d) {
      moveVector.add(right.clone().multiplyScalar(-speed));
    }
    
    // Vertical movement (Shift = down, Space = up)
    if (this.keys.space) {
      moveVector.y += speed;
    }
    if (this.keys.shift) {
      moveVector.y -= speed;
    }
    
    this.camera.position.add(moveVector);
  }

  /**
   * Render loop
   */
  startRenderLoop() {
    const animate = (timestamp) => {
      requestAnimationFrame(animate);
      
      // Calculate FPS
      if (this.lastFrameTime) {
        const delta = timestamp - this.lastFrameTime;
        this.fps = Math.round(1000 / delta);
      }
      this.lastFrameTime = timestamp;
      
      // Update flight controls
      this.updateFlightControls();
      
      // Update OrbitControls (disabled but keep for compatibility)
      this.controls.update();
      
      // Render
      this.renderer.render(this.scene, this.camera);
    };
    
    animate(0);
  }

  /**
   * AR Drawing Handlers
   */
  handleARDrawStart(position) {
    this.isARDrawing = true;
    this.arStroke = [position.clone()];
    
    // Create initial sphere
    const geometry = new THREE.SphereGeometry(this.brushSize, 8, 8);
    const material = this.createMaterial();
    const sphere = new THREE.Mesh(geometry, material);
    sphere.position.copy(position);
    this.scene.add(sphere);
    
    // Symmetry
    if (this.symmetryEnabled) {
      this.createSymmetricObject(sphere, position);
    }
    
    this.tempLine = new THREE.Group();
    this.tempLine.add(sphere);
    this.scene.add(this.tempLine);
    
    console.log('AR Drawing started');
  }

  handleARDrawMove(position) {
    if (!this.isARDrawing || !this.tempLine) return;
    
    this.arStroke.push(position.clone());
    
    // Add sphere at new position
    const geometry = new THREE.SphereGeometry(this.brushSize, 8, 8);
    const material = this.createMaterial();
    const sphere = new THREE.Mesh(geometry, material);
    sphere.position.copy(position);
    this.tempLine.add(sphere);
    
    // Symmetry
    if (this.symmetryEnabled) {
      this.createSymmetricObject(sphere, position);
    }
    
    // Add connecting cylinder
    if (this.arStroke.length > 1) {
      const lastPos = this.arStroke[this.arStroke.length - 2];
      const direction = new THREE.Vector3().subVectors(position, lastPos);
      const distance = direction.length();
      
      if (distance > 0.01) {
        const cylinder = new THREE.Mesh(
          new THREE.CylinderGeometry(this.brushSize, this.brushSize, distance, 8),
          material
        );
        cylinder.position.copy(lastPos).add(direction.multiplyScalar(0.5));
        cylinder.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          direction.normalize()
        );
        this.tempLine.add(cylinder);
        
        // Symmetry for cylinder
        if (this.symmetryEnabled) {
          this.createSymmetricObject(cylinder, cylinder.position);
        }
      }
    }
  }

  handleARDrawEnd() {
    if (!this.isARDrawing) return;
    
    this.isARDrawing = false;
    
    // Emit stroke complete event
    if (this.onStrokeComplete && this.arStroke.length > 0) {
      const strokeData = {
        tool: 'brush',
        color: this.currentColor,
        brushSize: this.brushSize,
        points: this.arStroke.map(p => ({ x: p.x, y: p.y, z: p.z }))
      };
      this.onStrokeComplete(strokeData);
    }
    
    this.arStroke = [];
    this.tempLine = null;
    console.log('AR Drawing ended');
  }

  /**
   * Getters and setters
   */
  getFPS() {
    return this.fps;
  }

  setTool(tool) {
    this.currentTool = tool;
  }

  setColor(color) {
    this.currentColor = color;
  }

  setBrushSize(size) {
    this.brushSize = parseFloat(size);
  }
  
  setDrawingDistance(distance) {
    this.drawingDistance = parseFloat(distance);
  }
  
  setDrawingMode(mode) {
    this.drawingMode = mode;
    
    // Switch the active drawing plane
    if (mode === '2d') {
      this.drawingPlane = this.drawingPlane2D;
      // Optional: Reset camera to top-down view for better 2D drawing
      // this.resetViewFor2D();
    } else {
      this.drawingPlane = this.drawingPlane3D;
    }
    
    console.log(`Switched to ${mode.toUpperCase()} drawing mode`);
  }
  
  getDrawingMode() {
    return this.drawingMode;
  }
  
  setSymmetry(enabled, axis = 'x') {
    this.symmetryEnabled = enabled;
    this.symmetryAxis = axis;
    console.log(`Symmetry ${enabled ? 'enabled' : 'disabled'} on ${axis.toUpperCase()} axis`);
  }
  
  setMaterialMetalness(value) {
    this.materialMetalness = Math.max(0, Math.min(1, parseFloat(value)));
  }
  
  setMaterialRoughness(value) {
    this.materialRoughness = Math.max(0, Math.min(1, parseFloat(value)));
  }
  
  setMaterialEmissive(value) {
    this.materialEmissive = Math.max(0, Math.min(1, parseFloat(value)));
  }

  getTool() {
    return this.currentTool;
  }

  getColor() {
    return this.currentColor;
  }

  getBrushSize() {
    return this.brushSize;
  }
}

export { Canvas3D };
