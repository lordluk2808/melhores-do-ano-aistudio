import { Camera, Check, Pencil, Plus, Trash2, Upload, UserPlus, X } from 'lucide-react';
import { type FormEvent, useRef, useState } from 'react';
import { uploadParticipantAvatar } from '../../lib/avatarUpload';
import { supabase } from '../../lib/supabase';
import type { Participant } from '../../types';
import { ParticipantAvatar } from '../ParticipantAvatar';

interface ParticipantsManagerProps {
  participants: Participant[];
  onRefresh: () => Promise<void>;
}

export function ParticipantsManager({ participants, onRefresh }: ParticipantsManagerProps) {
  const [name, setName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editAvatarUrl, setEditAvatarUrl] = useState('');
  const [editUploading, setEditUploading] = useState(false);
  const editFileInputRef = useRef<HTMLInputElement>(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleFileUpload = async (file: File, isEdit = false) => {
    setFormError(null);
    if (isEdit) setEditUploading(true);
    else setUploading(true);

    try {
      const url = await uploadParticipantAvatar(file);
      if (isEdit) setEditAvatarUrl(url);
      else setAvatarUrl(url);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao enviar foto.');
    } finally {
      if (isEdit) setEditUploading(false);
      else setUploading(false);
    }
  };

  const handleAddParticipant = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setFormError('Digite o nome do participante.');
      return;
    }

    setSaving(true);
    setFormError(null);
    const { error } = await supabase.from('participants').insert({
      name: trimmed,
      avatar_url: avatarUrl.trim() || null,
    });

    if (error) {
      setFormError(error.message);
    } else {
      setName('');
      setAvatarUrl('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      await onRefresh();
    }
    setSaving(false);
  };

  const startEditing = (participant: Participant) => {
    setEditingId(participant.id);
    setEditName(participant.name);
    setEditAvatarUrl(participant.avatar_url || '');
    setConfirmDeleteId(null);
    setFormError(null);
  };

  const handleSaveEdit = async (id: string) => {
    if (!supabase) return;
    const trimmed = editName.trim();
    if (!trimmed) {
      setFormError('O nome não pode ficar vazio.');
      return;
    }

    setSaving(true);
    const { error } = await supabase
      .from('participants')
      .update({
        name: trimmed,
        avatar_url: editAvatarUrl.trim() || null,
      })
      .eq('id', id);

    if (error) {
      setFormError(error.message);
    } else {
      setEditingId(null);
      await onRefresh();
    }
    setSaving(false);
  };

  const handleDelete = async (id: string) => {
    if (!supabase) return;
    const { error } = await supabase.from('participants').delete().eq('id', id);
    if (error) {
      setFormError(error.message);
    } else {
      setConfirmDeleteId(null);
      await onRefresh();
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#D4AF37]/20 pb-6">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#D4AF37]">
            Elenco Oficial
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-liquid-gold">
            Participantes da Premiação
          </h1>
          <p className="mt-1.5 text-sm text-slate-300">
            Edite, organize ou adicione os familiares com uma foto engraçada ou divertida para o tapete vermelho.
          </p>
        </div>
        <div className="text-sm text-slate-300 tabular-nums">
          <span className="font-semibold text-[#F3E5AB]">{participants.length}</span>{' '}
          {participants.length === 1 ? 'participante cadastrado' : 'participantes cadastrados'}
        </div>
      </div>

      {/* Formulário de Cadastro */}
      <form
        onSubmit={handleAddParticipant}
        className="gala-card mt-8 rounded-3xl p-6"
      >
        <div className="flex items-center gap-2.5 mb-5">
          <UserPlus className="h-5 w-5 text-[#D4AF37]" />
          <h2 className="text-base font-semibold text-[#F3E5AB]">Adicionar Participante</h2>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-12 md:items-end">
          <div className="md:col-span-5">
            <label htmlFor="participant-name" className="block text-xs font-medium text-slate-300 mb-2">
              Nome do familiar
            </label>
            <input
              id="participant-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Tia Maria, Primo Lucas..."
              className="w-full min-h-[44px] rounded-xl bg-slate-950 border border-slate-800 px-4 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div className="md:col-span-5">
            <label htmlFor="participant-avatar" className="block text-xs font-medium text-slate-300 mb-2">
              Foto engraçada ou divertida (envie um arquivo ou cole uma URL)
            </label>
            <div className="flex items-center gap-2">
              <input
                id="participant-avatar"
                type="text"
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                placeholder="https://... ou envie uma foto divertida"
                className="w-full min-h-[44px] rounded-xl bg-slate-950 border border-slate-800 px-4 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFileUpload(file, false);
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                title="Enviar foto do dispositivo"
                className="min-h-[44px] min-w-[44px] px-3.5 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 hover:bg-slate-700 transition-colors flex items-center justify-center gap-2 shrink-0 whitespace-nowrap text-xs font-medium disabled:opacity-50"
              >
                {uploading ? (
                  <span>Enviando...</span>
                ) : (
                  <>
                    <Upload className="h-4 w-4 text-amber-400" />
                    <span className="hidden sm:inline">Enviar Foto</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={saving || uploading}
              className="btn-liquid-gold shimmer-gold w-full min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-bold transition-all flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              <span>{saving ? 'Salvando...' : 'Adicionar'}</span>
            </button>
          </div>
        </div>

        {avatarUrl && (
          <div className="mt-4 flex items-center gap-3 text-xs text-slate-400">
            <ParticipantAvatar name={name || 'Preview'} avatarUrl={avatarUrl} size="sm" />
            <span>Pré-visualização da foto pronta</span>
            <button
              type="button"
              onClick={() => setAvatarUrl('')}
              className="text-slate-400 hover:text-slate-200 underline"
            >
              Remover foto
            </button>
          </div>
        )}

        {formError && (
          <p className="mt-3 text-sm text-rose-400" role="alert">
            {formError}
          </p>
        )}
      </form>

      {/* Lista de Participantes */}
      {participants.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-12 text-center">
          <Camera className="mx-auto h-10 w-10 text-slate-600" />
          <h3 className="mt-4 font-display text-xl font-semibold text-slate-200">
            Nenhum familiar cadastrado ainda
          </h3>
          <p className="mt-1.5 text-sm text-slate-400 max-w-md mx-auto">
            Adicione os membros da família acima para que eles apareçam como candidatos e possam votar pelo celular.
          </p>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {participants.map((participant) => {
            const isEditing = editingId === participant.id;
            const isConfirmingDelete = confirmDeleteId === participant.id;

            return (
              <div
                key={participant.id}
                className="gala-card overflow-hidden rounded-3xl flex flex-col justify-between transition-colors hover:border-[#D4AF37]/55"
              >
                {isEditing ? (
                  <div className="p-6 space-y-4">
                    <div className="flex flex-col items-center gap-3">
                      <ParticipantAvatar
                        name={editName || participant.name}
                        avatarUrl={editAvatarUrl || null}
                        size="xl"
                        goldFrame
                      />
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        aria-label="Editar nome"
                        className="w-full min-h-[44px] rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={editAvatarUrl}
                        onChange={(e) => setEditAvatarUrl(e.target.value)}
                        placeholder="URL da foto"
                        aria-label="Editar URL da foto"
                        className="w-full min-h-[42px] rounded-xl bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
                      />
                      <input
                        ref={editFileInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleFileUpload(file, true);
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => editFileInputRef.current?.click()}
                        disabled={editUploading}
                        className="min-h-[42px] px-3.5 rounded-xl bg-slate-800 text-xs font-medium text-slate-200 hover:bg-slate-700 shrink-0"
                      >
                        {editUploading ? '...' : 'Trocar Foto'}
                      </button>
                    </div>
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="min-h-[42px] px-3.5 rounded-xl text-xs font-medium text-slate-400 hover:text-slate-200"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveEdit(participant.id)}
                        disabled={saving || editUploading}
                        className="min-h-[42px] px-4 rounded-xl bg-amber-400 text-slate-950 text-xs font-semibold hover:bg-amber-300 flex items-center gap-1.5"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Salvar</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="relative">
                      <ParticipantAvatar
                        name={participant.name}
                        avatarUrl={participant.avatar_url}
                        shape="portrait"
                      />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-slate-900/90 to-transparent" />
                    </div>

                    <div className="px-5 py-4 flex items-center justify-between gap-3">
                      <h3 className="font-display text-xl font-bold text-slate-100 truncate">
                        {participant.name}
                      </h3>

                      {isConfirmingDelete ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleDelete(participant.id)}
                            className="min-h-[40px] px-3 rounded-xl bg-rose-500/20 text-rose-300 text-xs font-medium hover:bg-rose-500/30"
                          >
                            Excluir
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            aria-label="Cancelar exclusão"
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-800"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEditing(participant)}
                            aria-label={`Editar ${participant.name}`}
                            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-800 hover:text-amber-300 transition-colors"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(participant.id)}
                            aria-label={`Excluir ${participant.name}`}
                            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-800 hover:text-rose-400 transition-colors"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
