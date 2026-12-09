import { Component, type ReactNode } from 'react';
import { MonitorX } from 'lucide-react';
import { webglAvailable } from '@/features/workbench/SceneBase';

function Fallback({ detail }: { detail?: string }) {
  return (
    <div className="flex h-full items-center justify-center p-6" role="alert">
      <div className="max-w-sm rounded-xl border bg-card p-5 text-center">
        <MonitorX className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
        <p className="font-semibold">Tampilan 3D tidak bisa dibuka</p>
        <p className="mt-1 text-sm text-muted-foreground">Browser atau komputer ini belum mendukung WebGL. Coba Chrome/Edge/Firefox terbaru, nyalakan "akselerasi perangkat keras", atau pilih kualitas Rendah. Kode, Serial, dan pemeriksaan rangkaian tetap bisa dipakai.</p>
        {detail && <p className="mt-2 font-mono text-[11px] text-muted-foreground">{detail}</p>}
      </div>
    </div>
  );
}

export class CanvasBoundary extends Component<{ children: ReactNode }, { error?: string }> {
  state: { error?: string } = {};
  static getDerivedStateFromError(e: Error) {
    return { error: e.message };
  }
  render() {
    if (!webglAvailable()) return <Fallback />;
    if (this.state.error) return <Fallback detail={this.state.error} />;
    return this.props.children;
  }
}
