import { lazy, Suspense, useEffect, useRef } from 'react';
import { Panel, PanelGroup, PanelResizeHandle, type ImperativePanelHandle } from 'react-resizable-panels';
import { Toaster } from 'sonner';
import { Activity, BookOpen, Box, Code2, Globe2, Link2, Settings2, Target, Terminal } from 'lucide-react';
import { CodePanel } from '@/features/editor/CodePanel';
import { SerialPanel } from '@/features/editor/SerialPanel';
import { MissionsPanel } from '@/features/missions/MissionsPanel';
import { Onboarding } from '@/features/missions/Onboarding';
import { useGameStore } from '@/features/missions/store';
import { StatusPanel } from '@/features/simulation/StatusPanel';
import { session, useSimStore } from '@/features/simulation/store';
import { ConnectionsPanel } from '@/features/workbench/ConnectionsPanel';
import { LibraryPanel } from '@/features/workbench/LibraryPanel';
import { PropertiesPanel } from '@/features/workbench/PropertiesPanel';
import { useProjectStore } from '@/features/workbench/store';
import { ScrollArea } from '@/features/ui/components/scroll-area';
import { Skeleton } from '@/features/ui/components/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/features/ui/components/tabs';
import { TooltipProvider } from '@/features/ui/components/tooltip';
import { CanvasBoundary } from '@/features/ui/shell/CanvasBoundary';
import { CommandPalette } from '@/features/ui/shell/CommandPalette';
import { HelpDialog } from '@/features/ui/shell/HelpDialog';
import { useBuzzerAudio, useMediaQuery, useShortcuts } from '@/features/ui/shell/hooks';
import { installSfx } from '@/features/ui/sfx';
import { camRig } from '@/features/workbench/CameraRig';
import { StatusBar } from '@/features/ui/shell/StatusBar';
import { TemplatesDialog } from '@/features/ui/shell/TemplatesDialog';
import { TopBar } from '@/features/ui/shell/TopBar';
import { useUiStore, type CenterTab, type LeftTab, type RightTab } from '@/features/ui/store';
import { useT } from '@/i18n';
import { useWorldUi } from '@/features/worlds/store';

const WorkbenchCanvas = lazy(() => import('@/features/workbench/WorkbenchCanvas').then((m) => ({ default: m.WorkbenchCanvas })));
const WorldView = lazy(() => import('@/features/worlds/WorldView').then((m) => ({ default: m.WorldView })));

function CanvasLoading() {
  return (
    <div className="flex h-full flex-col gap-3 p-6" aria-busy="true" aria-label="Memuat tampilan 3D">
      <Skeleton className="h-6 w-40" />
      <Skeleton className="flex-1" />
    </div>
  );
}

function Center() {
  const t = useT();
  const tab = useUiStore((s) => s.centerTab);
  const set = useUiStore((s) => s.set);
  return (
    <Tabs value={tab} onValueChange={(v) => set({ centerTab: v as CenterTab })} className="flex h-full flex-col">
      <div className="flex items-center border-b px-2 py-1.5">
        <TabsList>
          <TabsTrigger value="bench" data-testid="tab-bench"><Box /> {t('center.bench')}</TabsTrigger>
          <TabsTrigger value="world" data-testid="tab-world"><Globe2 /> {t('center.world')}</TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value="bench" className="mt-0 min-h-0 flex-1">
        <CanvasBoundary><Suspense fallback={<CanvasLoading />}><WorkbenchCanvas /></Suspense></CanvasBoundary>
      </TabsContent>
      <TabsContent value="world" className="mt-0 min-h-0 flex-1">
        <CanvasBoundary><Suspense fallback={<CanvasLoading />}><WorldView /></Suspense></CanvasBoundary>
      </TabsContent>
    </Tabs>
  );
}

function Left() {
  const t = useT();
  const tab = useUiStore((s) => s.leftTab);
  const set = useUiStore((s) => s.set);
  return (
    <Tabs value={tab} onValueChange={(v) => set({ leftTab: v as LeftTab })} className="flex h-full flex-col">
      <div className="border-b px-2 py-1.5">
        <TabsList className="w-full">
          <TabsTrigger value="parts" className="flex-1"><BookOpen /> {t('left.parts')}</TabsTrigger>
          <TabsTrigger value="missions" className="flex-1" data-testid="tab-missions"><Target /> {t('left.missions')}</TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value="parts" className="mt-0 min-h-0 flex-1"><LibraryPanel /></TabsContent>
      <TabsContent value="missions" className="mt-0 min-h-0 flex-1"><MissionsPanel /></TabsContent>
    </Tabs>
  );
}

function Right({ tabs = ['code', 'props', 'serial', 'connections', 'status'] }: { tabs?: RightTab[] }) {
  const t = useT();
  const tab = useUiStore((s) => s.rightTab);
  const set = useUiStore((s) => s.set);
  const diagCount = useSimStore((s) => s.result.diagnostics.length);
  const meta: Record<RightTab, { icon: typeof Code2; label: string; body: JSX.Element; scroll: boolean }> = {
    code: { icon: Code2, label: t('right.code'), body: <CodePanel />, scroll: false },
    props: { icon: Settings2, label: t('right.props'), body: <PropertiesPanel />, scroll: true },
    serial: { icon: Terminal, label: t('right.serial'), body: <SerialPanel />, scroll: false },
    connections: { icon: Link2, label: t('right.connections'), body: <ConnectionsPanel />, scroll: true },
    status: { icon: Activity, label: t('right.status'), body: <StatusPanel />, scroll: true },
  };
  return (
    <Tabs value={tabs.includes(tab) ? tab : tabs[0]} onValueChange={(v) => set({ rightTab: v as RightTab })} className="flex h-full flex-col">
      <div className="overflow-x-auto border-b px-2 py-1.5">
        <TabsList>
          {tabs.map((k) => {
            const M = meta[k];
            return (
              <TabsTrigger key={k} value={k} data-testid={`tab-${k}`} title={M.label} aria-label={M.label} className="group">
                <M.icon /> <span className="hidden group-data-[state=active]:inline">{M.label}</span>
                {k === 'status' && diagCount > 0 && <span className="ml-0.5 rounded-full bg-destructive px-1 text-[10px] text-destructive-foreground">{diagCount}</span>}
              </TabsTrigger>
            );
          })}
        </TabsList>
      </div>
      {tabs.map((k) => (
        <TabsContent key={k} value={k} className="mt-0 min-h-0 flex-1">
          {meta[k].scroll ? <ScrollArea className="h-full">{meta[k].body}</ScrollArea> : meta[k].body}
        </TabsContent>
      ))}
    </Tabs>
  );
}

const Handle = () => <PanelResizeHandle className="mx-0.5 my-6 w-1 rounded-full transition-colors hover:bg-primary/40 data-[resize-handle-state=drag]:bg-primary focus-visible:bg-primary" />;
/** Kartu bento: tiap panel jadi kotak membulat terpisah dengan jarak di antaranya. */
const Bento = ({ children, glow }: { children: React.ReactNode; glow?: boolean }) =>
  glow ? (
    <div className="glow-ring h-full"><div className="glow-ring-edge"><div className="h-full overflow-hidden rounded-[calc(1rem-1.5px)] bg-card">{children}</div></div></div>
  ) : (
    <div className="h-full overflow-hidden rounded-2xl border bg-card">{children}</div>
  );

export default function App() {
  const mobile = useMediaQuery('(max-width: 767px)');
  const narrow = useMediaQuery('(max-width: 1100px)');
  const left = useRef<ImperativePanelHandle>(null);
  const right = useRef<ImperativePanelHandle>(null);
  const theme = useUiStore((s) => s.theme);
  const selected = useProjectStore((s) => s.selected);
  useShortcuts();
  useBuzzerAudio();
  useEffect(installSfx, []);

  useEffect(() => {
    if (!useGameStore.getState().onboarded) useUiStore.getState().set({ dialog: 'onboarding' });
    // Pegangan untuk test otomatis & debugging di konsol.
    (window as unknown as Record<string, unknown>).__IOTLAB__ = { project: useProjectStore, sim: useSimStore, ui: useUiStore, game: useGameStore, world: useWorldUi, session, cam: camRig };
  }, []);

  // Memilih komponen di meja langsung membuka tab Properti (kecuali sedang menulis kode).
  useEffect(() => {
    if (selected && useUiStore.getState().rightTab !== 'code') useUiStore.getState().set({ rightTab: 'props' });
  }, [selected]);

  const toggle = (p: React.RefObject<ImperativePanelHandle>) => {
    if (!p.current) return;
    if (p.current.isCollapsed()) p.current.expand();
    else p.current.collapse();
  };

  return (
    <TooltipProvider delayDuration={350}>
      <div className="flex h-full flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-primary focus:px-3 focus:py-1 focus:text-primary-foreground">Lewati ke konten</a>
        <TopBar compact={mobile} onToggleLeft={() => toggle(left)} onToggleRight={() => toggle(right)} />
        <main id="main" className="min-h-0 flex-1 px-2 pb-2">
          {mobile ? (
            <div className="flex h-full flex-col gap-2">
              <div className="h-[52%] min-h-0"><Bento glow><Center /></Bento></div>
              <div className="min-h-0 flex-1"><Bento><Right tabs={['serial', 'code', 'status']} /></Bento></div>
            </div>
          ) : (
            <PanelGroup direction="horizontal" style={{ overflow: 'visible' }} autoSaveId={narrow ? 'iotlab-layout-narrow' : 'iotlab-layout'}>
              <Panel ref={left} id="left" order={1} defaultSize={narrow ? 24 : 18} minSize={14} maxSize={32} collapsible collapsedSize={0}>
                <Bento><Left /></Bento>
              </Panel>
              <Handle />
              {/* overflow terlihat: cahaya kabur cincin meja kerja boleh keluar dari batas panel */}
              <Panel id="center" order={2} minSize={30} style={{ overflow: 'visible' }}>
                <Bento glow><Center /></Bento>
              </Panel>
              <Handle />
              <Panel ref={right} id="right" order={3} defaultSize={narrow ? 36 : 30} minSize={22} maxSize={55} collapsible collapsedSize={0}>
                <Bento><Right /></Bento>
              </Panel>
            </PanelGroup>
          )}
        </main>
        <StatusBar />
      </div>
      <Toaster theme={theme} position="bottom-right" richColors closeButton duration={3500} offset={40} />
      <CommandPalette />
      <HelpDialog />
      <TemplatesDialog />
      <Onboarding />
    </TooltipProvider>
  );
}
