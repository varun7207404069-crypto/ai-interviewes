'use client';
import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { Award, Copy, Check } from 'lucide-react';
import PageMasthead from '@/components/ui/PageMasthead';

interface Certificate {
  id: string;
  title: string;
  issuedAt: string;
  credentialCode: string;
  meta: Record<string, unknown>;
}

export default function CertificatesContent() {
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/certificates');
      if (res.status === 401) {
        setError('Sign in to view your certificates.');
        setCertificates([]);
        return;
      }
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Failed to load certificates');
        return;
      }
      setCertificates(json.certificates || []);
    } catch {
      setError('Failed to load certificates');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const copyCode = (id: string, code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="space-y-8">
      <PageMasthead
        title="Certificates"
        description="Credentials you have earned. Share the credential code with an employer so they can confirm it."
        stats={certificates.length ? [{ label: certificates.length === 1 ? 'Certificate' : 'Certificates', value: certificates.length }] : undefined}
      />

      {error && (
        <div className="rounded-xl border border-warning-border bg-warning-bg px-4 py-3 text-sm text-warning" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {[0, 1].map((i) => <div key={i} className="skeleton h-48 !rounded-xl" />)}
        </div>
      ) : certificates.length === 0 ? (
        <div className="surface py-16 px-6 text-center">
          <span className="mx-auto w-14 h-14 rounded-full bg-primary-soft text-primary grid place-items-center">
            <Award size={24} />
          </span>
          <p className="mt-4 text-[16px] font-600 text-foreground">No certificates yet</p>
          <p className="mt-1.5 text-sm text-ink-2 max-w-sm mx-auto">
            Finish a course or pass an assessment and your certificate appears here, ready to share.
          </p>
          <Link href="/courses" className="btn btn-primary mt-6">Browse courses</Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {certificates.map((cert) => (
            <article key={cert.id} className="surface p-1.5">
              <div className="rounded-[8px] border border-border px-6 pt-6 pb-5">
                <div className="flex items-start justify-between gap-6">
                  <div className="min-w-0">
                    <p className="text-[12.5px] text-muted-foreground">Certificate of completion</p>
                    <h3 className="mt-1.5 text-[17px] leading-snug font-600 text-foreground">
                      {cert.title}
                    </h3>
                    <p className="mt-2 text-[13.5px] text-ink-2">
                      Issued{' '}
                      {new Date(cert.issuedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
                    </p>
                  </div>
                  <span aria-hidden className="w-11 h-11 shrink-0 rounded-full grid place-items-center bg-primary-soft text-primary">
                    <Award size={20} />
                  </span>
                </div>
                <div className="mt-6 pt-4 border-t border-border flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11.5px] text-muted-foreground">Credential code</p>
                    <code className="block mt-0.5 text-[13px] font-600 text-foreground truncate">{cert.credentialCode}</code>
                  </div>
                  <button
                    onClick={() => copyCode(cert.id, cert.credentialCode)}
                    className="btn btn-sm btn-quiet shrink-0"
                    aria-label="Copy credential code"
                  >
                    {copiedId === cert.id ? <Check size={14} className="text-success" /> : <Copy size={14} />}
                    {copiedId === cert.id ? 'Copied' : 'Copy code'}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
