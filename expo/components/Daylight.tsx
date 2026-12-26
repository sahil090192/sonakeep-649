import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { Colors } from '@/constants/colors';

const scenes = {
  day: { sky: Colors.hero, stone: '#D8481A', night: false },
  dusk: { sky: ['#832852', '#B73739', '#F17821'], stone: '#9A303F', night: false },
  night: { sky: ['#181937', '#323167', '#73508C'], stone: '#353159', night: true },
} as const;

export function sceneForHour(hour: number) {
  if (hour < 6 || hour >= 20) return scenes.night;
  return hour >= 17 ? scenes.dusk : scenes.day;
}

export function useDaylight() {
  const [scene, setScene] = useState(() => sceneForHour(new Date().getHours()));
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function update() {
      clearTimeout(timer);
      const now = new Date();
      setScene(sceneForHour(now.getHours()));
      const next = new Date(now);
      next.setHours(now.getHours() + 1, 0, 0, 0);
      timer = setTimeout(update, next.getTime() - now.getTime() + 100);
    }
    update();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') update();
      else clearTimeout(timer);
    });
    return () => { clearTimeout(timer); subscription.remove(); };
  }, []);
  return scene;
}
