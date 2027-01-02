import React from 'react';
import { createRoot } from 'react-dom/client';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/app.css';
import './styles/agent.css';
import './styles/simplified.css';
import './styles/conversation.css';
import './styles/daily.css';
import './styles/settings.css';
import './styles/polish.css';
import './styles/stability.css';
import './styles/accounts.css';
import './styles/auto.css';
import './styles/interaction.css';
import './styles/settings-system.css';
import './styles/typography.css';
import './styles/panels.css';
import './styles/plugins.css';
import './styles/projects.css';
import './styles/skills.css';
import './styles/routines.css';
import './styles/videos.css';
import './styles/brain.css';
import './styles/ask.css';
import './styles/sharing.css';
import './styles/material.css';
import './styles/folders.css';
import './styles/incognito.css';
import './styles/usage.css';
import './styles/voice.css';
import './styles/phone.css';
import './styles/github.css';
import './styles/widgets.css';
import './styles/mentions.css';
import './styles/moonlight.css';
import './styles/look.css';
import './styles/fit.css';
import './styles/tour.css';
import { App } from './App';
import { Hints } from './components/Hints';
createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
    <Hints />
  </React.StrictMode>,
);
