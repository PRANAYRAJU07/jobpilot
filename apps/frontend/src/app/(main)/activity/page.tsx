'use client';

import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { activityApi } from '@/lib/api/sources';
import { ActivityTimeline, type TimelineItem } from '@/components/signature/ActivityTimeline';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Activity, Wifi, WifiOff, Loader2, Trash2 } from 'lucide-react';

export default function ActivityPage() {
  const [wsStatus, setWsStatus] = useState<'connecting' | 'connected' | 'disconnected'>('connecting');
  const [liveEvents, setLiveEvents] = useState<TimelineItem[]>([]);
  const wsRef = useRef<WebSocket | null>(null);

  const { data: history = [] } = useQuery({
    queryKey: ['activity-feed'],
    queryFn: () => activityApi.getActivity(40),
  });

  useEffect(() => {
    const wsUrl = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8001/ws';
    let retryTimer: ReturnType<typeof setTimeout>;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      setWsStatus('connecting');
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => setWsStatus('connected');
      ws.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(evt.data);
          setLiveEvents((prev) => [
            {
              id: `live-${Date.now()}-${Math.random().toString(36).slice(2)}`,
              type: parsed.event || parsed.type || 'LIVE_EVENT',
              title: parsed.data?.title || parsed.event || 'Live System Event',
              summary: parsed.data?.body || parsed.data?.reason || JSON.stringify(parsed.data || parsed).slice(0, 180),
              timestamp: new Date().toISOString(),
              live: true,
            },
            ...prev,
          ].slice(0, 50));
        } catch {
          // ignore raw frames
        }
      };
      ws.onclose = () => {
        if (disposed) return;
        setWsStatus('disconnected');
        retryTimer = setTimeout(connect, 5000);
      };
      ws.onerror = () => ws.close();
    };

    connect();
    return () => {
      disposed = true;
      clearTimeout(retryTimer);
      wsRef.current?.close();
    };
  }, []);

  const combined: TimelineItem[] = [
    ...liveEvents,
    ...history.map((h) => ({
      id: h.id,
      type: h.type,
      title: h.title,
      summary: h.summary,
      timestamp: h.timestamp || new Date().toISOString(),
    })),
  ];

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-widest text-[#C5F36A]">Telemetry Stream</span>
          <h1 className="editorial-heading text-3xl text-[var(--text-primary)] mt-1">System Activity</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Real-time WebSocket feed plus recent application, notification &amp; discovery events.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant={wsStatus === 'connected' ? 'success' : wsStatus === 'connecting' ? 'warning' : 'danger'} dot>
            {wsStatus === 'connected' ? (
              <span className="inline-flex items-center gap-1"><Wifi className="h-3 w-3" /> Connected</span>
            ) : wsStatus === 'connecting' ? (
              <span className="inline-flex items-center gap-1"><Loader2 className="h-3 w-3 animate-spin" /> Connecting</span>
            ) : (
              <span className="inline-flex items-center gap-1"><WifiOff className="h-3 w-3" /> Reconnecting</span>
            )}
          </Badge>
          {liveEvents.length > 0 && (
            <Button size="xs" variant="secondary" onClick={() => setLiveEvents([])} icon={<Trash2 className="h-3.5 w-3.5" />}>
              Clear Live
            </Button>
          )}
        </div>
      </div>

      {combined.length === 0 ? (
        <EmptyState
          icon={<Activity className="h-6 w-6" />}
          title="No activity recorded yet"
          description="Events from job scans, notifications, and application transitions appear here in real time."
        />
      ) : (
        <ActivityTimeline items={combined} />
      )}
    </div>
  );
}
