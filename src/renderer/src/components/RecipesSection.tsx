import { sure } from './Asks';
import { BookMarked } from 'lucide-react';
import { useEffect, useState } from 'react';
import { RECIPE_MOST, type Recipe } from '../../../shared/notebook';
import { request, useMilo } from '../state';
import { SettingsGroup } from './SettingsControls';
import { Button } from './ui';

function One({ recipe, change }: { recipe: Recipe; change: (work: Promise<Recipe[]>) => Promise<boolean> }) {
  const [title, setTitle] = useState(recipe.title);
  const [text, setText] = useState(recipe.text);
  const { notify } = useMilo();
  return (
    <details className="notebook-conversation">
      <summary>
        <span className="memory-text">{recipe.title}<small className="muted">{[recipe.project, new Date(recipe.at).toLocaleDateString(), recipe.used > 0 && `used ${recipe.used} ${recipe.used === 1 ? 'time' : 'times'}`].filter(Boolean).join(', ')}</small></span>
      </summary>
      <div className="memory-part">
        <input aria-label="Name of the recipe" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
        <textarea aria-label="How it is made" rows={12} maxLength={RECIPE_MOST} value={text} onChange={(e) => setText(e.target.value)} />
        <div className="memory-actions">
          <Button type="button" variant="primary" disabled={!title.trim() || !text.trim() || (title === recipe.title && text === recipe.text)} onClick={() => void change(request('recipe.change', { action: 'edit', id: recipe.id, title, text })).then((ok) => ok && notify('Saved.'))}>Save</Button>
          <Button type="button" data-tone="destructive" onClick={async () => void ((await sure(`Delete the recipe “${recipe.title}”?`, 'Delete recipe')) && change(request('recipe.change', { action: 'remove', id: recipe.id })))}>Delete</Button>
        </div>
      </div>
    </details>
  );
}

/** Settings → Memory → Recipes: how something the user liked was made. */
export function RecipesSection() {
  const { notify } = useMilo();
  const [all, setAll] = useState<Recipe[] | null>(null);
  const change = (work: Promise<Recipe[]>) => work.then((r) => (setAll(r), true)).catch((e: Error) => (notify(e.message), false));
  useEffect(() => void change(request('recipe.list', undefined)), []);
  if (!all) return null;
  return (
    <SettingsGroup
      icon={<BookMarked size={20} />}
      id="memory-recipes"
      title="Recipes"
      description="How something you liked was made. An agent gets the one that fits when you ask for something similar."
      status={all.length ? `${all.length} kept` : 'None yet'}
    >
      {all.length ? all.map((r) => <One key={`${r.id}${r.at}`} recipe={r} change={change} />) : <p className="muted">When you like a result, open the “…” menu of its conversation and choose “Keep as a recipe”. In Milo mode the button is in the summary.</p>}
    </SettingsGroup>
  );
}
