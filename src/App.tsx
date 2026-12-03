import { Scene } from './three/Scene';
import { useGame } from './store/gameStore';
import { Hud } from './ui/Hud';
import { Hand } from './ui/Hand';
import { Chronicle } from './ui/Chronicle';
import { Announcer } from './ui/Announcer';
import { PieceInfo, TargetPrompt, TitleScreen, VictoryScreen } from './ui/Screens';

export default function App() {
  const phase = useGame((s) => s.phase);
  return (
    <div className="app">
      <div className="scene">
        <Scene />
      </div>
      <div className="vignette" />
      {phase !== 'title' && (
        <div className="ui">
          <Hud />
          <Chronicle />
          <Hand />
          <PieceInfo />
          <TargetPrompt />
          <Announcer />
        </div>
      )}
      <TitleScreen />
      <VictoryScreen />
    </div>
  );
}
