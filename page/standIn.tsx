/** What the parts of Milo that this page shows ask of the app around them. Here there is only a browser. */
export async function request(op: string, input: { text?: string; url?: string }) {
  if (op === 'clipboard.write') await navigator.clipboard.writeText(input.text || '');
  if (op === 'link.open' && /^(https?|mailto):/i.test(input.url || '')) window.open(input.url, '_blank', 'noopener,noreferrer');
}
const attempt = async (work: () => Promise<unknown>) => void (await work().catch(() => {}));
export const useMilo = () => ({ attempt });
export const onPhone = false;
export const requestOpenFile = () => {};
/** A picture that lay in the project folder of the chat. */
export const WorkspaceImage = ({ caption }: { caption?: string }) => <span className="omitted-image">[Picture{caption ? `: ${caption}` : ''}, which stayed on the computer of the chat’s owner]</span>;
/** The program that draws diagrams is four times as large as everything else here. */
export default {
  initialize() {},
  parse: async () => { throw Error('this page shows only its text.'); },
  render: async () => ({ svg: '' }),
};
