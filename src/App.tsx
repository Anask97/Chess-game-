import { useEffect } from 'react';
import { setAmbience } from './audio/sound';
import { Scene } from './three/Scene';
import { useGame } from './store/gameStore';
import { useCampaign } from './campaign/store';
import { Hud } from './ui/Hud';
import { Hand } from './ui/Hand';
import { Chronicle } from './ui/Chronicle';
import { Announcer } from './ui/Announcer';
import { PieceInfo, TargetPrompt, TitleScreen, VictoryScreen } from './ui/Screens';
import { Overworld } from './world/Overworld';
import { CampaignOverlay, EndingScreen } from './campaign/ui/CampaignOverlay';
import { BattleBarks } from './three/battlelife/BattleLife';

/**
 * Screens: 'title' and 'battle' use the chess canvas; 'world' swaps it for the
 * explorable realm (only one WebGL canvas is ever mounted); 'ending' is the finale.
 */
export default function App() {
  const phase = useGame((s) => s.phase);
  const screen = useCampaign((s) => s.screen);
  const chess = screen === 'title' || screen === 'battle';
  // one bed of sound per screen: drums on the board, wind and birdsong in the realm
  useEffect(() => {
    setAmbience(screen === 'world' ? 'world' : screen === 'battle' ? 'battle' : 'quiet');
  }, [screen]);
  return (
    <div className="app">
      {chess && (
        <div className="scene">
          <Scene />
        </div>
      )}
      {screen === 'world' && <Overworld />}
      <div className="vignette" />
      {screen === 'battle' && phase !== 'title' && (
        <div className="ui">
          <Hud />
          <Chronicle />
          <Hand />
          <PieceInfo />
          <TargetPrompt />
          <BattleBarks />
          <Announcer />
        </div>
      )}
      {screen === 'world' && <CampaignOverlay />}
      {screen === 'title' && <TitleScreen />}
      {screen === 'battle' && <VictoryScreen />}
      {screen === 'ending' && <EndingScreen />}
    </div>
  );
}
