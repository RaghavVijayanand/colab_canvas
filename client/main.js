/**
 * Main Application
 * Coordinates 3D canvas drawing, WebSocket communication, and UI interactions
 */

import { Canvas3D } from './canvas.js';
import { WebSocketManager } from './websocket.js';
import { ARDrawing } from './ar-drawing.js';

// Global instances
let canvas3D;
let wsManager;
let arDrawing;
let currentRoom = 'default';

// Previous point for remote drawing
const remoteDrawingState = new Map(); // userId -> {lastPoint, tool, color, brushSize}

/**
 * Initialize the application
 */
function init() {
  // Show join modal
  showJoinModal();
  
  // Initialize 3D canvas
  canvas3D = new Canvas3D('canvas-3d');
  
  // Initialize WebSocket manager
  wsManager = new WebSocketManager();
  
  // Initialize AR drawing and pass WebSocket reference
  arDrawing = new ARDrawing(canvas3D);
  
  // Setup canvas callbacks
  setupCanvasCallbacks();
  
  // Setup WebSocket callbacks
  setupWebSocketCallbacks();
  
  // Setup UI event listeners
  setupUIListeners();
  
  // Connect to server
  wsManager.connect();
  
  // Give AR access to WebSocket after connection
  wsManager.onConnected = () => {
    arDrawing.setWebSocket(wsManager.socket);
    updateConnectionStatus(true);
  };
  
  // Start UI update loops
  startUIUpdates();
}
/**
 * Setup canvas event callbacks
 */
function setupCanvasCallbacks() {
  // Real-time drawing
  canvas3D.onDraw = (data) => {
    wsManager.sendDraw(data);
  };
  
  // Stroke complete
  canvas3D.onStrokeComplete = (data) => {
    wsManager.sendStrokeComplete(data);
  };
  
  // Cursor movement
  canvas3D.onCursorMove = (position) => {
    wsManager.sendCursorMove(position);
  };
}

/**
 * Setup WebSocket event callbacks
 */
function setupWebSocketCallbacks() {
  // Connection events
  wsManager.onConnected = () => {
    updateConnectionStatus(true);
  };
  
  wsManager.onDisconnected = () => {
    updateConnectionStatus(false);
  };
  
  // Room events
  wsManager.onRoomJoined = (data) => {
    console.log('Room joined successfully');
    hideJoinModal();
    updateUserInfo(data.user);
    updateUsersList(data.users);
    
    // Load initial drawing state
    if (data.drawingState && data.drawingState.operations) {
      canvas3D.redrawFromHistory(data.drawingState.operations);
    }
  };
  
  wsManager.onUserJoined = (data) => {
    updateUsersList(data.users);
    showNotification(`${data.user.username} joined the room`);
  };
  
  wsManager.onUserLeft = (data) => {
    updateUsersList(data.users);
    showNotification(`${data.username} left the room`);
  };
  
  // Drawing events
  wsManager.onDraw = (data) => {
    // Handle real-time drawing from other users
    canvas3D.drawRealtimePoint(data, data.userId);
  };
  
  wsManager.onOperationAdded = (data) => {
    // Operation added confirmation (not needed for display as we already drew it)
    console.log('Operation added to history:', data.id);
  };
  
  // Cursor events
  wsManager.onCursorMove = (data) => {
    canvas3D.drawCursor(data.userId, data.username, data.cursor, data.color);
  };
  
  // Undo/Redo events
  wsManager.onUndo = (data) => {
    console.log('Undo operation:', data);
    // Redraw canvas from current state
    const operations = data.operation.id >= 0 ? 
      wsManager.drawingOperations?.slice(0, data.newIndex + 1) || [] : [];
    canvas3D.redrawFromHistory(operations);
    
    if (data.userId !== wsManager.socket?.id) {
      showNotification(`${data.username} undid an action`);
    }
  };
  
  wsManager.onRedo = (data) => {
    console.log('Redo operation:', data);
    // Redraw the operation
    if (data.operation.type === 'stroke') {
      canvas3D.drawStroke(data.operation, data.operation.id);
    }
    
    if (data.userId !== wsManager.socket?.id) {
      showNotification(`${data.username} redid an action`);
    }
  };
  
  // Clear events
  wsManager.onClear = (data) => {
    canvas3D.clearScene();
    
    if (data.userId !== wsManager.socket?.id) {
      showNotification(`${data.username} cleared the canvas`);
    }
  };
}

/**
 * Setup UI event listeners
 */
function setupUIListeners() {
  // Join room button
  document.getElementById('join-btn').addEventListener('click', handleJoinRoom);
  
  // Enter key in input fields
  document.getElementById('username-input').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') handleJoinRoom();
  });
  document.getElementById('room-input').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') handleJoinRoom();
  });
  
  // Tool buttons
  document.getElementById('brush-tool').addEventListener('click', () => {
    setTool('brush');
  });
  document.getElementById('eraser-tool').addEventListener('click', () => {
    setTool('eraser');
  });
  document.getElementById('sphere-tool').addEventListener('click', () => {
    setTool('sphere');
  });
  document.getElementById('cube-tool').addEventListener('click', () => {
    setTool('cube');
  });
  document.getElementById('select-tool').addEventListener('click', () => {
    setTool('select');
  });
  
  // Drawing mode toggle
  document.getElementById('mode-2d').addEventListener('click', () => {
    setDrawingMode('2d');
  });
  document.getElementById('mode-3d').addEventListener('click', () => {
    setDrawingMode('3d');
  });
  document.getElementById('mode-ar').addEventListener('click', () => {
    setDrawingMode('ar');
  });
  
  // AR controls
  document.getElementById('start-ar-btn').addEventListener('click', async () => {
    await arDrawing.start();
  });
  
  document.getElementById('stop-ar-btn').addEventListener('click', () => {
    arDrawing.stop();
  });
  
  // Symmetry controls
  document.getElementById('symmetry-toggle').addEventListener('change', (e) => {
    const enabled = e.target.checked;
    document.getElementById('symmetry-axis').style.display = enabled ? 'block' : 'none';
    canvas3D.setSymmetry(enabled, 'x');
  });
  
  document.getElementById('axis-x').addEventListener('click', () => {
    setSymmetryAxis('x');
  });
  document.getElementById('axis-y').addEventListener('click', () => {
    setSymmetryAxis('y');
  });
  document.getElementById('axis-z').addEventListener('click', () => {
    setSymmetryAxis('z');
  });
  
  // Material controls
  document.getElementById('metalness').addEventListener('input', (e) => {
    const value = parseFloat(e.target.value);
    canvas3D.setMaterialMetalness(value);
    document.getElementById('metalness-value').textContent = value.toFixed(1);
  });
  
  document.getElementById('roughness').addEventListener('input', (e) => {
    const value = parseFloat(e.target.value);
    canvas3D.setMaterialRoughness(value);
    document.getElementById('roughness-value').textContent = value.toFixed(1);
  });
  
  document.getElementById('emissive').addEventListener('input', (e) => {
    const value = parseFloat(e.target.value);
    canvas3D.setMaterialEmissive(value);
    document.getElementById('emissive-value').textContent = value.toFixed(1);
  });
  
  // Color picker
  document.getElementById('color-picker').addEventListener('input', (e) => {
    canvas3D.setColor(e.target.value);
  });
  
  // Preset colors
  document.querySelectorAll('.color-preset').forEach(preset => {
    preset.addEventListener('click', () => {
      const color = preset.dataset.color;
      canvas3D.setColor(color);
      document.getElementById('color-picker').value = color;
    });
  });
  
  // Brush size
  document.getElementById('brush-size').addEventListener('input', (e) => {
    const size = parseFloat(e.target.value);
    canvas3D.setBrushSize(size);
    updateBrushPreview(size);
  });
  
  // Action buttons
  document.getElementById('undo-btn').addEventListener('click', () => {
    wsManager.sendUndo();
  });
  
  document.getElementById('redo-btn').addEventListener('click', () => {
    wsManager.sendRedo();
  });
  
  document.getElementById('clear-btn').addEventListener('click', () => {
    if (confirm('Are you sure you want to clear the canvas for everyone?')) {
      wsManager.sendClear();
    }
  });
  
  // 3D specific controls
  document.getElementById('reset-view-btn').addEventListener('click', () => {
    canvas3D.resetView();
  });
  
  document.getElementById('toggle-grid-btn').addEventListener('click', () => {
    canvas3D.toggleGrid();
  });
  
  // Drawing distance slider
  document.getElementById('drawing-distance').addEventListener('input', (e) => {
    const distance = parseFloat(e.target.value);
    canvas3D.setDrawingDistance(distance);
    document.getElementById('distance-value').textContent = distance.toFixed(1);
  });
  
  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    // Ctrl+Z: Undo
    if (e.ctrlKey && e.key === 'z' && !e.shiftKey) {
      e.preventDefault();
      wsManager.sendUndo();
    }
    
    // Ctrl+Y or Ctrl+Shift+Z: Redo
    if ((e.ctrlKey && e.key === 'y') || (e.ctrlKey && e.shiftKey && e.key === 'z')) {
      e.preventDefault();
      wsManager.sendRedo();
    }
    
    // B: Brush tool
    if (e.key === 'b' || e.key === 'B') {
      setTool('brush');
    }
    
    // E: Eraser tool
    if (e.key === 'e' || e.key === 'E') {
      setTool('eraser');
    }
    
    // S: Sphere tool
    if (e.key === 's' || e.key === 'S') {
      setTool('sphere');
    }
    
    // C: Cube tool
    if (e.key === 'c' || e.key === 'C') {
      setTool('cube');
    }
    
    // V: Select tool
    if (e.key === 'v' || e.key === 'V') {
      setTool('select');
    }
    
    // T: Toggle between 2D and 3D mode
    if (e.key === 't' || e.key === 'T') {
      const currentMode = canvas3D.getDrawingMode();
      setDrawingMode(currentMode === '2d' ? '3d' : '2d');
    }
  });
  
  // Initialize brush preview (moved to startUIUpdates)
}

/**
 * Handle room join
 */
function handleJoinRoom() {
  const username = document.getElementById('username-input').value.trim() || 'Guest';
  const roomId = document.getElementById('room-input').value.trim() || 'default';
  
  currentRoom = roomId;
  wsManager.joinRoom(roomId, username);
  
  document.getElementById('room-name').textContent = `Room: ${roomId}`;
}

/**
 * Set current tool
 */
function setTool(tool) {
  canvas3D.setTool(tool);
  
  // Update UI
  document.querySelectorAll('.tool-btn').forEach(btn => {
    btn.classList.remove('active');
  });
  
  if (tool === 'brush') {
    document.getElementById('brush-tool').classList.add('active');
  } else if (tool === 'eraser') {
    document.getElementById('eraser-tool').classList.add('active');
  } else if (tool === 'sphere') {
    document.getElementById('sphere-tool').classList.add('active');
  } else if (tool === 'cube') {
    document.getElementById('cube-tool').classList.add('active');
  } else if (tool === 'select') {
    document.getElementById('select-tool').classList.add('active');
  }
}

/**
 * Set drawing mode (2D, 3D, or AR)
 */
function setDrawingMode(mode) {
  canvas3D.setDrawingMode(mode);
  
  // Update UI - separate handling for mode buttons
  const modeButtons = document.querySelectorAll('#mode-2d, #mode-3d, #mode-ar');
  modeButtons.forEach(btn => {
    btn.classList.remove('active');
  });
  
  if (mode === '2d') {
    document.getElementById('mode-2d').classList.add('active');
    document.getElementById('ar-controls').style.display = 'none';
  } else if (mode === '3d') {
    document.getElementById('mode-3d').classList.add('active');
    document.getElementById('ar-controls').style.display = 'none';
  } else if (mode === 'ar') {
    document.getElementById('mode-ar').classList.add('active');
    document.getElementById('ar-controls').style.display = 'block';
  }
}

/**
 * Set symmetry axis
 */
function setSymmetryAxis(axis) {
  canvas3D.setSymmetry(true, axis);
  
  // Update UI - only for symmetry axis buttons (not mode buttons)
  const axisButtons = ['axis-x', 'axis-y', 'axis-z'];
  axisButtons.forEach(id => {
    const btn = document.getElementById(id);
    if (btn) {
      btn.classList.remove('active');
    }
  });
  
  const activeBtn = document.getElementById(`axis-${axis}`);
  if (activeBtn) {
    activeBtn.classList.add('active');
  }
}

/**
 * Update brush preview
 */
function updateBrushPreview(size) {
  const preview = document.getElementById('brush-preview-dot');
  const sizeValue = document.getElementById('brush-size-value');
  
  const pixelSize = Math.max(5, Math.min(50, size * 50));
  preview.style.width = `${pixelSize}px`;
  preview.style.height = `${pixelSize}px`;
  preview.style.background = canvas3D.getColor();
  sizeValue.textContent = size.toFixed(1);
}

/**
 * Update connection status
 */
function updateConnectionStatus(connected) {
  const statusEl = document.getElementById('connection-status');
  const statusText = statusEl.querySelector('.status-text');
  
  if (connected) {
    statusEl.classList.remove('disconnected');
    statusEl.classList.add('connected');
    statusText.textContent = 'Connected';
  } else {
    statusEl.classList.remove('connected');
    statusEl.classList.add('disconnected');
    statusText.textContent = 'Disconnected';
  }
}

/**
 * Update user info
 */
function updateUserInfo(user) {
  document.getElementById('user-name').textContent = `User: ${user.username}`;
  document.getElementById('user-name').style.background = user.color;
  document.getElementById('user-name').style.color = 'white';
}

/**
 * Update users list
 */
function updateUsersList(users) {
  const usersList = document.getElementById('users-list');
  const userCount = document.getElementById('user-count');
  
  userCount.textContent = users.length;
  
  usersList.innerHTML = users.map(user => `
    <div class="user-item">
      <div class="user-color-dot" style="background: ${user.color};"></div>
      <span class="user-name">${user.username}</span>
    </div>
  `).join('');
}

/**
 * Show notification
 */
function showNotification(message) {
  console.log('Notification:', message);
  // Could be enhanced with a toast notification system
}

/**
 * Show join modal
 */
function showJoinModal() {
  document.getElementById('join-modal').classList.remove('hidden');
}

/**
 * Hide join modal
 */
function hideJoinModal() {
  document.getElementById('join-modal').classList.add('hidden');
}

/**
 * Start UI update loops
 */
function startUIUpdates() {
  // Update FPS counter
  setInterval(() => {
    document.getElementById('fps-counter').textContent = canvas3D.getFPS();
  }, 500);
  
  // Update latency
  setInterval(() => {
    const latency = wsManager.getLatency();
    document.getElementById('latency').textContent = latency > 0 ? `${latency}ms` : '-';
  }, 1000);
  
  // Initialize brush preview
  updateBrushPreview(canvas3D.getBrushSize());
}

// Initialize application when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
