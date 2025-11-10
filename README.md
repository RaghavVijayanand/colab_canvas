# 🎨 Collaborative 3D Drawing Canvas

A real-time multi-user **3D drawing application** built with vanilla JavaScript, Three.js (WebGL), Node.js, and WebSockets (Socket.io). Multiple users can draw simultaneously in 3D space with instant synchronization, global undo/redo, and live cursor tracking.

## ✨ Features

### Core Functionality
- **Real-time 3D Drawing**: See other users' strokes as they draw in 3D space in real-time
- **3D Drawing Tools**: 
  - 3D Brush (draw freeform strokes in 3D)
  - Eraser (remove objects)
  - Sphere tool (place 3D spheres)
  - Cube tool (place 3D cubes)
- **Interactive 3D View**:
  - **Left Click + Drag**: Draw in 3D space
  - **Right Click + Drag**: Rotate camera around scene
  - **Mouse Wheel**: Zoom in/out
- **Color Picker**: Full color palette + preset colors
- **Adjustable Brush Size**: 0.1 to 2.0 units
- **Global Undo/Redo**: Works across all users with consistent state
- **User Presence**: See who's online with assigned colors
- **3D Cursor Tracking**: View other users' cursor positions in 3D space
- **Room System**: Support for multiple isolated drawing rooms
- **Performance Metrics**: Live FPS and network latency display

### Technical Highlights
- **Vanilla JavaScript**: No frontend frameworks (React/Vue) - pure DOM manipulation
- **Three.js/WebGL**: Professional 3D rendering with hardware acceleration
- **WebSocket Synchronization**: Socket.io for reliable real-time communication
- **Efficient 3D Rendering**: Optimized scene graph with 60 FPS performance
- **Mobile Support**: Touch events for drawing on mobile devices
- **Keyboard Shortcuts**: Ctrl+Z (undo), Ctrl+Y (redo), B (brush), E (eraser), S (sphere), C (cube)

## 🚀 Quick Start

### Prerequisites
- Node.js (v14 or higher)
- npm or yarn

### Installation

1. **Install dependencies**:
```bash
npm install
```

2. **Start the server**:
```bash
npm start
```

3. **Open in browser**:
Navigate to `http://localhost:3000`

4. **Test with multiple users**:
- Open multiple browser windows/tabs
- Or open on different devices on the same network
- Each user gets a unique color automatically

### Development Mode

For auto-restart on file changes:
```bash
npm run dev
```

## 📖 How to Use

1. **Join a Room**:
   - Enter your name (or use default "Guest")
   - Enter room name (default is "default")
   - Click "Join Room"

2. **3D Drawing**:
   - **Left Click + Drag** on the 3D canvas to draw
   - **Right Click + Drag** to rotate the camera view
   - **Scroll** to zoom in/out
   - Select tools: 3D Brush, Eraser, Sphere, or Cube
   - Choose a color from the picker or presets
   - Adjust brush size with the slider (0.1 - 2.0)

3. **3D Navigation**:
   - Use **Reset View** button to return camera to default position
   - Use **Toggle Grid** to show/hide the ground grid
   - The grid helps with spatial orientation

4. **Collaboration**:
   - See other users drawing in real-time in 3D space
   - View their 3D cursor positions with usernames
   - Undo/redo affects the entire 3D scene globally
   - All users see the same 3D objects and camera can rotate independently

5. **Keyboard Shortcuts**:
   - `Ctrl+Z`: Undo
   - `Ctrl+Y` or `Ctrl+Shift+Z`: Redo
   - `B`: Switch to 3D Brush
   - `E`: Switch to Eraser
   - `S`: Switch to Sphere tool
   - `C`: Switch to Cube tool

## 🏗️ Project Structure

```
collaborative-canvas/
├── client/                 # Frontend files
│   ├── index.html         # Main HTML structure with 3D container
│   ├── style.css          # Styling and layout
│   ├── canvas.js          # 3D canvas logic using Three.js (ES6 module)
│   ├── websocket.js       # WebSocket client manager (ES6 module)
│   └── main.js            # App initialization & coordination (ES6 module)
├── server/                # Backend files
│   ├── server.js          # Express + Socket.io server
│   ├── rooms.js           # Room and user management
│   └── drawing-state.js   # 3D drawing operation history
├── package.json           # Dependencies (Express, Socket.io, Three.js)
├── README.md              # This file
└── ARCHITECTURE.md        # Technical architecture details
```

## 🎯 Technical Implementation

### 3D Canvas Architecture
- **Three.js/WebGL**: Professional 3D rendering with hardware acceleration
- **Scene Graph**: Efficient 3D object management with meshes and materials
- **OrbitControls**: Intuitive camera control (rotate, zoom, pan)
- **Raycasting**: Accurate 3D position detection from 2D mouse input
- **Real-time 3D Objects**: Spheres, cubes, and freeform brush strokes in 3D space
- **Grid Helper**: Visual reference for spatial orientation

### Real-time Synchronization
- **Event Streaming**: Draw events sent in real-time during stroke
- **Operation History**: Complete strokes saved to server history
- **State Reconciliation**: New users receive full canvas state on join
- **Conflict Resolution**: Last-write-wins with timestamp ordering

### Global Undo/Redo
- **Centralized History**: Server maintains single source of truth
- **Index-based Navigation**: Track current position in operation history
- **Broadcast Updates**: All clients redraw when undo/redo occurs
- **Consistent State**: Guaranteed synchronization across all users

## 🔧 Configuration

### Server Port
Default: `3000`

Change by setting environment variable:
```bash
PORT=8080 npm start
```

### Room Cleanup
Empty rooms are automatically deleted after 5 minutes of inactivity.

## 📊 Performance Characteristics

### Optimization Strategies
1. **Throttled Cursor Updates**: Limited to 20Hz (50ms intervals)
2. **Efficient Redrawing**: Only redraw affected areas when possible
3. **Canvas Double Buffering**: Separate layers for static and dynamic content
4. **WebSocket Batching**: Group small operations to reduce overhead

### Expected Performance
- **FPS**: 60fps on modern browsers
- **Latency**: <100ms on local network, varies with internet connection
- **Concurrent Users**: Tested with 10+ simultaneous users
- **Canvas Size**: Adaptive to viewport (responsive)

## 🐛 Known Limitations

1. **Canvas Persistence**: Canvas is not saved to database (in-memory only)
2. **Large History**: Very long drawing sessions may consume memory
3. **Network Recovery**: Reconnection doesn't replay missed events
4. **Mobile UX**: Touch gestures could be enhanced (pinch-zoom, etc.)
5. **Browser Compatibility**: Best on Chrome/Firefox (modern ES6+ required)

## 🔍 Testing

### Multi-User Testing
1. Open `http://localhost:3000` in multiple browser windows
2. Join the same room with different usernames
3. Test drawing simultaneously
4. Test undo/redo operations
5. Check cursor tracking

### Network Testing
On local network:
1. Find server IP: `ipconfig` (Windows) or `ifconfig` (Mac/Linux)
2. Access from other device: `http://<server-ip>:3000`

## 🚧 Future Enhancements

- [ ] Database persistence (MongoDB/PostgreSQL)
- [ ] User authentication and sessions
- [ ] More drawing tools (shapes, text, images)
- [ ] Layer system
- [ ] Export canvas as PNG/SVG
- [ ] Chat functionality
- [ ] Admin controls (kick users, lock canvas)
- [ ] Drawing playback/replay
- [ ] Collaborative permissions (view-only mode)

## 📝 Time Spent

- **Planning & Architecture**: ~1 hour
- **Server Implementation**: ~2 hours
- **Client Canvas Logic**: ~2 hours
- **WebSocket Integration**: ~1.5 hours
- **UI/UX Development**: ~2 hours
- **Testing & Debugging**: ~1.5 hours
- **Documentation**: ~1 hour
- **Total**: ~11 hours

## 📄 License

MIT License - Feel free to use this project for learning or commercial purposes.

## 🤝 Contributing

This is a technical assessment project, but feedback and suggestions are welcome!

## 📧 Support

For issues or questions, please open a GitHub issue or contact the developer.

---

**Built with ❤️ using Vanilla JavaScript and Socket.io**
