import { Check, Copy, Database, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import schemaSql from '../../supabase/schema.sql?raw';
import { isSupabaseConfigured } from '../lib/supabase';
import { AnimatedPremiereBackdrop } from './AnimatedPremiereBackdrop';

interface SupabaseSetupNoticeProps {
  schemaMissing?: boolean;
  errorMessage?: string | null;
  onRetry?: () => void;
}

export function SupabaseSetupNotice({
  schemaMissing = false,
  errorMessage,
  onRetry,
}: SupabaseSetupNoticeProps) {
  const [copiedSql, setCopiedSql] = useState(false);

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(schemaSql);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 2400);
    } catch {
      // ignore clipboard error
    }
  };

  return (
    <div className="gala-backdrop relative min-h-screen text-slate-100 px-4 py-10 sm:px-8">
      <AnimatedPremiereBackdrop />
      <div className="relative z-10 mx-auto max-w-3xl">
        <div className="flex items-center gap-3 text-[#D4AF37] mb-3">
          <Database className="h-6 w-6" />
          <span className="text-sm font-medium">Configuração do Banco de Dados</span>
        </div>

        <h1 className="font-display text-3xl sm:text-4xl font-bold text-liquid-gold">
          Conecte o Supabase para iniciar a premiação
        </h1>
        <p className="mt-2 text-sm sm:text-base text-slate-300 leading-relaxed">
          {!isSupabaseConfigured
            ? 'As variáveis de ambiente do Supabase ainda não estão configuradas neste projeto.'
            : errorMessage || 'As tabelas necessárias ainda não foram criadas no seu projeto Supabase.'}
        </p>

        {!isSupabaseConfigured && (
          <div className="mt-6 rounded-2xl bg-slate-900 border border-slate-800 p-5 sm:p-6">
            <h2 className="text-base font-semibold text-slate-100">
              1. Variáveis de Ambiente Necessárias
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Adicione as chaves públicas do seu projeto Supabase no arquivo <code className="text-amber-300">.env</code> (ou nas variáveis de ambiente da hospedagem):
            </p>
            <pre className="mt-3 overflow-x-auto rounded-xl bg-slate-950 border border-slate-800 p-4 text-xs font-mono-tabular text-amber-200">
{`VITE_SUPABASE_URL="https://seu-projeto.supabase.co"
VITE_SUPABASE_ANON_KEY="sua-anon-key-publica"`}
            </pre>
          </div>
        )}

        <div className="mt-6 rounded-2xl bg-slate-900 border border-slate-800 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                {!isSupabaseConfigured || schemaMissing
                  ? '2. Execute o Script SQL no Supabase SQL Editor'
                  : 'Script SQL do Banco'}
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Cria as tabelas <code className="text-slate-200">participants</code>,{' '}
                <code className="text-slate-200">categories</code>,{' '}
                <code className="text-slate-200">event_state</code>,{' '}
                <code className="text-slate-200">votes</code>, políticas RLS e Realtime.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopySql}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-sm font-semibold hover:bg-amber-300 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              {copiedSql ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>SQL Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  <span>Copiar Script SQL</span>
                </>
              )}
            </button>
          </div>

          <pre className="mt-4 max-h-80 overflow-auto rounded-xl bg-slate-950 border border-slate-800 p-4 text-xs font-mono-tabular text-slate-300 leading-relaxed">
            {schemaSql}
          </pre>

          {onRetry && (
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={onRetry}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-800 text-slate-100 text-sm font-medium hover:bg-slate-700 transition-colors inline-flex items-center gap-2 whitespace-nowrap"
              >
                <RefreshCw className="h-4 w-4" />
                <span>Verificar Conexão Novamente</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
