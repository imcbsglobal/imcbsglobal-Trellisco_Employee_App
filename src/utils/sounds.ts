import { Audio } from 'expo-av';

let _sound: Audio.Sound | null = null;

export async function playReactionSound(): Promise<void> {
  try {
    if (_sound) {
      await _sound.replayAsync();
      return;
    }
    const { sound } = await Audio.Sound.createAsync(require('../../assets/reaction-pop.wav'));
    _sound = sound;
    await _sound.playAsync();
  } catch {}
}
