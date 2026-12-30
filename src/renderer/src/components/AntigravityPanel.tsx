import { ComposerAction, ComposerStatus, HistoryFrame } from './ConversationFrame';
import { ConnectionRecovery } from './ConnectionRecovery';
import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import type { AntigravityDetection, AntigravityState } from '../../../shared/antigravity';
import type { RuntimeControl } from './SessionToolbar';
import type { Message } from '../../../shared/contracts';
import { useAgent } from '../agentState';
import { request } from '../state';
import { MentionsInComposer } from './Mentions';
import { AutoTextarea } from './AutoTextarea';
import { SessionToolbar } from './SessionToolbar';
import { ContextIndicator } from './ContextIndicator';
import { ConversationMessage } from './ConversationMessage';
import { ProjectInComposer } from './ProjectPicker';
import { Sitter } from '../mascot/Sitter';
import { HomeWidgets } from './HomeWidgets';
import { Button } from './ui';
export function AntigravityPanel({
  control,
  draft,
  onDraft,
  archivedMessages = [],
  continued,
}: {
  control: RuntimeControl;
  draft?: string;
  onDraft?: Dispatch<SetStateAction<string>>;
  archivedMessages?: Message[];
  continued?:(id:string)=>void;
}) {
  const { workspace } = useAgent();
  const [state, setState] = useState<AntigravityState | null>(null);
  const [detection, setDetection] = useState<AntigravityDetection | null>(null);
  const [localText, setLocalText] = useState(''),
    [error, setError] = useState('');
  const text = draft ?? localText,
    setText = onDraft || setLocalText;
  useEffect(() => {
    let live = true,
      pending = false;
    setState(null);
    void request('antigravity.detect', undefined)
      .then((d) => {
        if (live) setDetection(d);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    const poll = async () => {
      if (!workspace || pending || !live) return;
      pending = true;
      try {
        const value = await request('antigravity.state', {
          workspaceId: workspace.id,
          chatId: control.chatId,
        });
        if (live) {
          setState(value);
          setError('');
        }
      } catch (e) {
        if (live) setError((e as Error).message);
      } finally {
        pending = false;
      }
    };
    void poll();
    const timer = setInterval(poll, 600);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [control.chatId, workspace?.id]);
  return (
    <div className="opencode-panel conversation-agent has-history-frame" aria-label="Antigravity coding agent">
      <HistoryFrame label="Antigravity conversation" attention={state?.permissions.length ? 'Approval needed' : undefined}>
        {archivedMessages.map((m) => (
          <ConversationMessage key={m.id} message={m} />
        ))}
        {state?.text && (
          <article className="message">
            <strong>Antigravity</strong>
            <p>{state.text}</p>
          </article>
        )}
        {state?.activity.map((item) => (
          <details key={item.id} className="agent-activity">
            <summary>
              {item.text || item.type} · {item.status || 'Activity'}
            </summary>
            {item.file && (
              <>
                <p>{item.file}</p>
                <pre>{item.oldText}</pre>
                <pre>{item.newText}</pre>
              </>
            )}
          </details>
        ))}
      {!archivedMessages.length && !state?.text && (
        <div className="conversation-welcome">
          <Sitter chatId={control.chatId} home className="milo-host" />
          <h2>Build with Antigravity</h2>
          <p>
            {state?.phase === 'connected'
              ? 'Connected. Your model and thinking level are in the picker below.'
              : 'Choose the model picker below and select Connect to set up Antigravity.'}
          </p>
          <span>
            {state?.phase === 'connected'
              ? 'Coding with Antigravity unlocks once its tool restrictions are verified; use OpenCode for coding meanwhile.'
              : 'OpenCode remains available from the model picker.'}
          </span>
          <HomeWidgets />
        </div>
      )}
      {error && (
        <p role="alert" className="history-error">
          {error}
        </p>
      )}
      <div className="recovery-panel">
        <ConnectionRecovery chatId={control.chatId} workspaceId={workspace?.id} issue={state?.issue} continued={continued}/>
      </div>
      {state?.permissions.map((permission) => (
        <section
          key={permission.id}
          className="permission-content"
          aria-label="Antigravity permission request"
        >
          <h3>{permission.title}</h3>
          <pre>{permission.resources.join('\n')}</pre>
          {permission.choices.map((choice) => (
            <Button
              key={choice.id}
              onClick={() => {
                if (workspace)
                  void request('antigravity.permission', {
                    workspaceId: workspace.id,
                    chatId: control.chatId,
                    requestId: permission.id,
                    optionId: choice.id,
                  }).catch((e) => setError(e.message));
              }}
            >
              {choice.name}
            </Button>
          ))}
        </section>
      ))}
      </HistoryFrame>
      <form
        className="agent-configuration"
        onSubmit={(e) => {
          e.preventDefault();
          if (workspace)
            void request('antigravity.prompt', {
              workspaceId: workspace.id,
              chatId: control.chatId,
              text,
            }).catch((e) => setError(e.message));
        }}
      >
        <Sitter chatId={control.chatId} />
        <MentionsInComposer />
        <label className="setup-draft">
          Message
          <AutoTextarea
            aria-label="Antigravity draft message"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Draft a message…"
          />
        </label>
        <div className="composer-bottom">
          <ProjectInComposer />
          <SessionToolbar
            value={{ providerId: '', modelId: '', agentId: '', variantId: null }}
            change={() => {}}
            runtimeControl={{ ...control, state }}
            rings={<ContextIndicator session={null} connected={false} />}
          />
          <ComposerAction live={false} onStop={() => {}} disabled={!state?.executionSupported || !text.trim()} />
        </div>
        <ComposerStatus text={error || 'Agent execution isn’t available yet. Use OpenCode for coding.'} tone={error ? 'error' : 'muted'} />
      </form>
    </div>
  );
}
