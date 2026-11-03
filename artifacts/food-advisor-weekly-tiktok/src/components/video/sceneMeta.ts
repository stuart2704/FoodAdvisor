export interface SceneDetails { title: string; filePath: string; }
const f = 'src/components/video/Scenes.tsx';
export const SCENE_DETAILS: Record<string, SceneDetails> = {
  hook: { title: 'Hook', filePath: f }, diners: { title: 'Diners', filePath: f }, owners: { title: 'Owners', filePath: f },
  offer: { title: 'Pilot offer', filePath: f }, lockup: { title: 'Lockup', filePath: f },
};
