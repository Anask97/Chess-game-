import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
import { useGame } from './store/gameStore';
import { useCampaign } from './campaign/store';
import { audioStatus } from './audio/sound';

// handy for debugging from the console
(window as unknown as { __game: typeof useGame }).__game = useGame;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
(window as unknown as { __campaign: typeof useCampaign }).__campaign = useCampaign;
(window as unknown as { __audio: typeof audioStatus }).__audio = audioStatus;
