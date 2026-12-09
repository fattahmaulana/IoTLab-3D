import { z } from 'zod';
import type { Project } from './types';

export const PROJECT_VERSION = 1 as const;

const propValue = z.union([z.number(), z.string(), z.boolean()]);

export const projectSchema = z.object({
  version: z.literal(PROJECT_VERSION),
  name: z.string().max(80),
  components: z.array(z.object({
    id: z.string(),
    type: z.string(),
    x: z.number(),
    z: z.number(),
    rot: z.number().int().min(0).max(3),
    props: z.record(z.string(), propValue),
  })),
  wires: z.array(z.object({ id: z.string(), from: z.string(), to: z.string(), color: z.string() })),
  code: z.string().max(100_000),
  world: z.enum(['gate', 'robot', 'home', 'traffic']),
});

/** Validasi data proyek (dari localStorage/berkas). Mengembalikan null bila rusak atau versinya tidak cocok. */
export function parseProject(data: unknown): Project | null {
  const r = projectSchema.safeParse(data);
  return r.success ? (r.data as Project) : null;
}
