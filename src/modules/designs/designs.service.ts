import { createClient } from '@/lib/supabase/client';
import {
  DEFAULT_HARDWARE_CONFIG,
  DEFAULT_ROOM_CONFIG,
  DesignDocumentSchema,
  type DesignDocument,
} from '../blueprint-engine/design-schema';
import { BlueprintParamsSchema } from '../blueprint-engine/types';

export interface SavedDesignRecord {
  id: string;
  title: string;
  category: string;
  mode: 'parametric' | 'freeform';
  document: DesignDocument;
  createdAt: string;
  updatedAt: string;
  storageSource: 'supabase' | 'local';
}

const LOCAL_STORAGE_KEY = 'gst_planos_saved_designs_v2';

function normalizeDesignFromRow(
  id: string,
  title: string,
  rawParams: unknown,
  createdAt: string,
  updatedAt: string,
  storageSource: 'supabase' | 'local'
): SavedDesignRecord | null {
  // 1. Try v2 DesignDocument
  const v2 = DesignDocumentSchema.safeParse(rawParams);
  if (v2.success) {
    const doc: DesignDocument = {
      ...v2.data,
      id,
      name: title || v2.data.name,
      updatedAt,
    };
    return {
      id,
      title: doc.name,
      category:
        doc.mode === 'freeform'
          ? 'freeform'
          : doc.templateParams?.category ?? 'kitchen_cabinet',
      mode: doc.mode,
      document: doc,
      createdAt,
      updatedAt,
      storageSource,
    };
  }

  // 2. Fallback: Legacy v1 BlueprintParams stored directly in params JSONB
  const v1 = BlueprintParamsSchema.safeParse(rawParams);
  if (v1.success) {
    const doc: DesignDocument = {
      schemaVersion: 2,
      id,
      name: title || 'Plano Guardado',
      mode: 'parametric',
      templateParams: v1.data,
      freeformParts: [],
      partMaterialOverrides: {},
      hardware: DEFAULT_HARDWARE_CONFIG,
      room: DEFAULT_ROOM_CONFIG,
      updatedAt,
    };
    return {
      id,
      title: doc.name,
      category: v1.data.category,
      mode: 'parametric',
      document: doc,
      createdAt,
      updatedAt,
      storageSource,
    };
  }

  return null;
}

function readLocalDesigns(): SavedDesignRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedDesignRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalDesigns(records: SavedDesignRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

async function getSupabaseContext(): Promise<{
  supabase: ReturnType<typeof createClient>;
  userId: string;
  tenantId: string;
} | null> {
  try {
    if (
      !process.env.NEXT_PUBLIC_SUPABASE_URL ||
      !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    ) {
      return null;
    }
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;

    const { data: profile } = await supabase
      .from('profiles')
      .select('tenant_id')
      .eq('id', user.id)
      .single();

    if (!profile?.tenant_id) return null;
    return { supabase, userId: user.id, tenantId: profile.tenant_id };
  } catch {
    return null;
  }
}

export async function listSavedDesigns(): Promise<{
  records: SavedDesignRecord[];
  source: 'supabase' | 'local';
}> {
  const ctx = await getSupabaseContext();
  if (ctx) {
    const { data, error } = await ctx.supabase
      .from('saved_blueprints')
      .select('id, title, category, params, created_at, updated_at')
      .order('updated_at', { ascending: false });

    if (!error && data) {
      const normalized = data
        .map((row) =>
          normalizeDesignFromRow(
            row.id,
            row.title,
            row.params,
            row.created_at,
            row.updated_at,
            'supabase'
          )
        )
        .filter((r): r is SavedDesignRecord => r !== null);
      return { records: normalized, source: 'supabase' };
    }
  }

  const local = readLocalDesigns().sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt)
  );
  return { records: local, source: 'local' };
}

export async function saveDesignDocument(
  doc: DesignDocument,
  options?: { asNewCopy?: boolean }
): Promise<SavedDesignRecord> {
  const validated = DesignDocumentSchema.parse(doc);
  const nowIso = new Date().toISOString();
  const category =
    validated.mode === 'freeform'
      ? 'freeform'
      : validated.templateParams?.category ?? 'kitchen_cabinet';
  const payloadDoc: DesignDocument = {
    ...validated,
    updatedAt: nowIso,
  };

  const isUpdate = Boolean(validated.id) && !options?.asNewCopy;
  const ctx = await getSupabaseContext();

  if (ctx) {
    if (isUpdate && validated.id) {
      const { data, error } = await ctx.supabase
        .from('saved_blueprints')
        .update({
          title: payloadDoc.name,
          category,
          params: payloadDoc,
          updated_at: nowIso,
        })
        .eq('id', validated.id)
        .select('id, title, category, params, created_at, updated_at')
        .single();

      if (!error && data) {
        const rec = normalizeDesignFromRow(
          data.id,
          data.title,
          data.params,
          data.created_at,
          data.updated_at,
          'supabase'
        );
        if (rec) return rec;
      }
    } else {
      const { data, error } = await ctx.supabase
        .from('saved_blueprints')
        .insert({
          tenant_id: ctx.tenantId,
          created_by: ctx.userId,
          title: payloadDoc.name,
          category,
          params: payloadDoc,
        })
        .select('id, title, category, params, created_at, updated_at')
        .single();

      if (!error && data) {
        const rec = normalizeDesignFromRow(
          data.id,
          data.title,
          data.params,
          data.created_at,
          data.updated_at,
          'supabase'
        );
        if (rec) return rec;
      }
    }
  }

  // Fallback to local persistence
  const local = readLocalDesigns();
  const id =
    isUpdate && validated.id
      ? validated.id
      : `local-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const existing = local.find((r) => r.id === id);

  const record: SavedDesignRecord = {
    id,
    title: payloadDoc.name,
    category,
    mode: payloadDoc.mode,
    document: { ...payloadDoc, id },
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
    storageSource: 'local',
  };

  const next = existing
    ? local.map((r) => (r.id === id ? record : r))
    : [record, ...local];
  writeLocalDesigns(next);
  return record;
}

export async function deleteSavedDesign(id: string): Promise<void> {
  const ctx = await getSupabaseContext();
  if (ctx && !id.startsWith('local-')) {
    const { error } = await ctx.supabase
      .from('saved_blueprints')
      .delete()
      .eq('id', id);
    if (!error) return;
  }

  const local = readLocalDesigns();
  writeLocalDesigns(local.filter((r) => r.id !== id));
}

export async function duplicateSavedDesign(
  record: SavedDesignRecord
): Promise<SavedDesignRecord> {
  return saveDesignDocument(
    {
      ...record.document,
      id: undefined,
      name: `${record.title} (Copia)`,
    },
    { asNewCopy: true }
  );
}
