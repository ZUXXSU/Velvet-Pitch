'use client';

import { useTemplateMutations } from '@velvet/api-client';
import { Dialog, PillButton, PillInput, PillTextarea, toast } from '@velvet/ui';
import { BarChart3, Copy, LayoutTemplate } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { errorMessage } from '@/lib/errors';
import { routes } from '@/lib/routes';

export function useCampaignTools(c: { id: string; title: string }): { items: { key: string; label: string; icon: ReactNode; onSelect: () => void }[]; dialog: ReactNode } {
  const router = useRouter();
  const m = useTemplateMutations();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const duplicate = async () => {
    try {
      const r = await m.duplicate.mutateAsync(c.id);
      toast.success('Draft copy created');
      router.push(routes.campaign(r.campaignId));
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  const save = async () => {
    try {
      await m.save.mutateAsync({ campaignId: c.id, name: name.trim(), description: description.trim() || undefined });
      toast.success('Saved as template');
      setOpen(false);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return {
    items: [
      { key: 'duplicate', label: 'Duplicate campaign', icon: <Copy />, onSelect: () => void duplicate() },
      { key: 'template', label: 'Save as template', icon: <LayoutTemplate />, onSelect: () => { setName(`${c.title} template`.slice(0, 80)); setOpen(true); } },
      { key: 'roi', label: 'ROI analytics', icon: <BarChart3 />, onSelect: () => router.push(routes.campaignRoi(c.id)) },
    ],
    dialog: (
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="Save as template"
        description="Copies the brief, deliverables, budget and criteria. Applicants are never copied."
        footer={
          <PillButton onClick={() => void save()} disabled={name.trim().length < 2 || m.save.isPending} loading={m.save.isPending}>
            Save template
          </PillButton>
        }
      >
        <div className="space-y-3">
          <PillInput label="Template name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
          <PillTextarea label="Description (optional)" value={description} maxLength={400} onChange={(e) => setDescription(e.target.value)} />
        </div>
      </Dialog>
    ),
  };
}
