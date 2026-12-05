'use client';

import React, { useMemo, useEffect } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useLtrGetTemplateHtmlQuery } from '../services/letters.api';
import {
  DEFAULT_TEMPLATE,
  renderTemplate,
  resolveTemplateUrl,
  type TemplateData,
} from '../utils/letterTemplate';

interface LetterTemplateFrameProps {
  templateKey: string | null;
  data: TemplateData;
  title?: string;
  frameRef?: React.RefObject<HTMLIFrameElement | null>;
  className?: string;
  fallbackNotice?: string;
  isResolvingAssets?: boolean;
  onWaitingChange?: (waiting: boolean) => void;
}

export const LetterTemplateFrame: React.FC<LetterTemplateFrameProps> = ({
  templateKey,
  data,
  title = 'Official Letter',
  frameRef,
  className = 'h-full w-full border-0',
  fallbackNotice = 'The template HTML file could not be downloaded, so the standard layout is shown.',
  isResolvingAssets = false,
  onWaitingChange,
}) => {
  const url = templateKey ? resolveTemplateUrl(templateKey) : null;
  const {
    data: templateHtml,
    isFetching,
    isError,
  } = useLtrGetTemplateHtmlQuery(url ?? '', {
    skip: !url,
  });

  const source = url && templateHtml && !isError ? templateHtml : DEFAULT_TEMPLATE;
  const srcDoc = useMemo(() => renderTemplate(source, data), [source, data]);
  const isWaiting = isResolvingAssets || (Boolean(url) && isFetching && !templateHtml);

  useEffect(() => {
    onWaitingChange?.(isWaiting);
  }, [isWaiting, onWaitingChange]);

  return (
    <div
      className="flex flex-col h-full w-full min-h-0 bg-white"
      style={{ colorScheme: 'light', isolation: 'isolate' }}
    >
      {url && isError && (
        <div
          role="alert"
          className="flex items-center gap-2 bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs text-amber-800 shrink-0"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
          <span>{fallbackNotice}</span>
        </div>
      )}

      <div className="relative flex-1 min-h-0 bg-slate-200/80" style={{ isolation: 'isolate' }}>
        {isWaiting ? (
          <div
            role="status"
            className="flex h-full items-center justify-center gap-2 text-xs font-medium text-slate-600"
          >
            <div className="w-4 h-4 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin" />
            <span>Loading official letter, signature &amp; stamp…</span>
          </div>
        ) : (
          <iframe
            ref={frameRef}
            title={title}
            sandbox="allow-same-origin allow-modals"
            srcDoc={srcDoc}
            style={{
              colorScheme: 'light',
              backgroundColor: '#ffffff',
              isolation: 'isolate',
              opacity: 1,
              filter: 'none',
              mixBlendMode: 'normal',
            }}
            className={className}
          />
        )}
      </div>
    </div>
  );
};

export default LetterTemplateFrame;
