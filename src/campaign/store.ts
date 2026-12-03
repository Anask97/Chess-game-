/** STUB: campaign store. Implements CampaignState from ./types. */
import { create } from 'zustand';
import type { CampaignState } from './types';
import { useGame } from '../store/gameStore';

const noop = () => {};
export const useCampaign = create<CampaignState>((set) => ({
  screen: 'title', hasSave: false, chapter: 1, crowns: 0, renown: 0, locations: {},
  upgrades: { warchest: 0, quartermaster: 0, veterans: 0, scouts: 0, chapel: 0 },
  memorial: [], veterans: {}, hero: { x: 0, z: 78, heading: 0 }, defeatedPatrols: [], openedChests: [], cardStash: [],
  flags: {}, battlesWon: 0, battlesLost: 0, objective: '', dialogue: null, panel: 'none', prompt: null, activeBattle: null,
  lastReport: null, toasts: [],
  newCampaign: () => set({ screen: 'world' }),
  continueCampaign: () => set({ screen: 'world' }),
  quickBattle: () => { set({ screen: 'battle' }); useGame.getState().startGame(); },
  toTitle: () => { useGame.getState().backToTitle(); set({ screen: 'title' }); },
  setHero: noop, interactLocation: noop, confirmAttack: noop, cancelPrompt: noop, engagePatrol: noop, talkTo: noop,
  openChest: noop, startDialogue: noop, advanceDialogue: noop, setPanel: noop, buyUpgrade: noop, resolveBattle: noop,
  retryBattle: noop, dismissReport: noop, toast: noop,
}));
