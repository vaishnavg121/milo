import { Mic } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { VoiceView } from '../../../shared/voice';
import { request, useMilo } from '../state';
import { SettingsGroup, SettingsRow } from './SettingsControls';
import { Button } from './ui';
import { VoiceDownload } from './VoiceDownload';

/** Settings > General > Voice typing. */
export function VoiceSettings() {
  const { attempt } = useMilo();
  const [view, setView] = useState<VoiceView | null>(null);
  useEffect(() => void request('voice.view', undefined).then(setView).catch(() => {}), []);
  return (
    <SettingsGroup
      icon={<Mic size={20} />}
      id="voice-typing"
      title="Voice typing"
      description="Speak your messages with the microphone in the message box, or press Ctrl+Shift+M."
      status={view?.state === 'ready' ? 'Ready. Speak with the microphone in the message box.' : 'Speak your messages. Needs one download.'}
    >
      <SettingsRow title="Speech model" description="Runs on this computer and understands English. What you say is not sent anywhere or saved. NVIDIA Parakeet TDT 0.6B v2, CC BY 4.0, prepared by sherpa-onnx.">
        {view?.state === 'ready' ? (
          <Button data-tone="destructive" onClick={() => void attempt(async () => setView(await request('voice.remove', undefined)))}>Remove ({Math.round(view.total / 1e6)} MB)</Button>
        ) : (
          view && <VoiceDownload view={view} change={setView} />
        )}
      </SettingsRow>
    </SettingsGroup>
  );
}
