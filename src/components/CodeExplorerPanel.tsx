import React, {useMemo, useState} from 'react';
import {Check, Copy, Download, FileCode2, FolderOpen} from 'lucide-react';
import {AndroidApp, LauncherConfig} from '../types/launcher';
import {
  downloadAndroidProjectZip,
  generateAndroidProjectFiles,
} from '../utils/androidProjectGenerator';

interface CodeExplorerPanelProps {
  config: LauncherConfig;
  apps: AndroidApp[];
}

export const CodeExplorerPanel: React.FC<CodeExplorerPanelProps> = ({
  config,
  apps,
}) => {
  const files = useMemo(
    () => generateAndroidProjectFiles(config, apps),
    [config, apps],
  );

  const [selectedPath, setSelectedPath] = useState<string>(
    () => files.find((f) => f.path.endsWith('HomeScreen.kt'))?.path ?? files[0].path,
  );
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);

  const activeFile = useMemo(
    () => files.find((f) => f.path === selectedPath) ?? files[0],
    [files, selectedPath],
  );

  const handleCopy = async () => {
    await navigator.clipboard.writeText(activeFile.content);
    setCopiedPath(activeFile.path);
    window.setTimeout(() => setCopiedPath(null), 1600);
  };

  const handleDownload = async () => {
    setIsDownloading(true);
    try {
      await downloadAndroidProjectZip(config, apps);
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Generated Android Studio Source ({files.length} files)
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Real Kotlin + Jetpack Compose code pre-configured with your 6 static slots, hidden apps, and swipeable Widget Screen.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownload}
          disabled={isDownloading}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          {isDownloading ? 'Packaging ZIP...' : 'Download Android Project (.zip)'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] border border-slate-200 rounded-xl overflow-hidden bg-white min-h-[560px]">
        {/* Project File Tree */}
        <div className="border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-50/70 p-2.5 overflow-y-auto max-h-[260px] lg:max-h-[600px] studio-scroll">
          <div className="flex items-center gap-1.5 px-2 py-1.5 text-xs font-medium text-slate-500 mb-1">
            <FolderOpen className="w-3.5 h-3.5" />
            <span>{config.launcherName.trim() || 'RailLauncher'}</span>
          </div>
          <div className="space-y-0.5">
            {files.map((file) => {
              const isSelected = file.path === activeFile.path;
              const shortName = file.path.split('/').pop() ?? file.path;
              const parentDir = file.path.includes('/')
                ? file.path.slice(0, file.path.lastIndexOf('/'))
                : '';

              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedPath(file.path)}
                  className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors flex items-start gap-2 ${
                    isSelected
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-slate-200/60'
                  }`}
                >
                  <FileCode2
                    className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                      isSelected ? 'text-blue-300' : 'text-slate-400'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium truncate">{shortName}</div>
                    {parentDir && (
                      <div
                        className={`text-[10px] font-mono truncate ${
                          isSelected ? 'text-slate-300' : 'text-slate-400'
                        }`}
                      >
                        {parentDir}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Source Code Viewer */}
        <div className="flex flex-col min-w-0 bg-slate-950 text-slate-100">
          <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-slate-800 bg-slate-900">
            <div className="min-w-0">
              <div className="text-xs font-mono text-slate-200 truncate">
                {activeFile.path}
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                {activeFile.description}
              </div>
            </div>

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              {copiedPath === activeFile.path ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy File
                </>
              )}
            </button>
          </div>

          <pre className="flex-1 p-4 text-xs font-mono leading-relaxed overflow-auto max-h-[540px] text-slate-200 studio-scroll">
            <code>{activeFile.content}</code>
          </pre>
        </div>
      </div>
    </div>
  );
};
