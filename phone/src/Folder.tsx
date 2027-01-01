import { ArrowLeft } from 'lucide-react';
import { IconButton } from '../../src/renderer/src/components/ui';
import { request, useMilo } from '../../src/renderer/src/state';
import { FolderPage } from '../../src/renderer/src/views/Folder';

/** The home page of a folder. What else can be done with it stands in the sidebar. */
export function Folder({ id, back, open }: { id: string; back: () => void; open: (chatId: string) => void }) {
  const { attempt } = useMilo();
  return (
    <div className="phone-page">
      <main className="phone-scroll">
        <FolderPage
          id={id}
          open={open}
          gone={back}
          newChat={() => void attempt(async () => open((await request('chat.create', { draft: true, fresh: true, folder: id })).id))}
          back={<IconButton label="Back" onClick={back}><ArrowLeft size={20} aria-hidden="true" /></IconButton>}
        />
      </main>
    </div>
  );
}
