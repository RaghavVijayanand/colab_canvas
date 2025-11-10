/**
 * Server-side AR session manager
 * Simple relay - clients process MediaPipe locally and send landmarks
 */

class ARProcessor {
  constructor() {
    this.activeUsers = new Set();
  }

  async initializeForUser(userId) {
    this.activeUsers.add(userId);
    console.log(`AR session started for user ${userId}`);
    return true;
  }

  async processLandmarks(userId, landmarks) {
    if (!this.activeUsers.has(userId)) {
      return { error: 'AR session not initialized' };
    }

    return {
      success: true,
      landmarks: landmarks,
      timestamp: Date.now()
    };
  }

  cleanupForUser(userId) {
    this.activeUsers.delete(userId);
    console.log(`AR session ended for user ${userId}`);
  }

  getStatus() {
    return {
      activeUsers: Array.from(this.activeUsers),
      userCount: this.activeUsers.size
    };
  }
}

const arProcessor = new ARProcessor();

module.exports = arProcessor;
