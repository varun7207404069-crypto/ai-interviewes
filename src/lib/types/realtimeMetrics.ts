/** Response shape of GET /api/admin/realtime-metrics. */

export interface JobQueueMetrics {
  pending: number;
  running: number;
  failed: number;
  completed_last_hour: number;
  avg_wait_ms: number;
}

export interface RedisMetrics {
  available: boolean;
  hitRate: number;
  missRate: number;
  totalCommands: number;
  connectedClients: number;
  usedMemoryMb: number;
  keyCount: number;
}

export interface AILatencyMetrics {
  provider: string;
  p50Ms: number;
  p95Ms: number;
  errorRate: number;
  requestsLastMinute: number;
}

export interface SessionMetrics {
  activeSessions: number;
  activeInterviews: number;
  signalingPeers: number;
}

export interface RealtimeMetrics {
  timestamp: string;
  jobQueue: JobQueueMetrics;
  redis: RedisMetrics;
  aiLatency: AILatencyMetrics[];
  sessions: SessionMetrics;
}
