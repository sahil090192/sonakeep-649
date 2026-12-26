import { TabGlyph } from '@/components/Motion';
import React from 'react';
import { Tabs } from 'expo-router';
import { LayoutDashboard, Layers, BarChart3, Settings } from 'lucide-react-native';
import { Colors } from '@/constants/colors';

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: Colors.action,
        tabBarInactiveTintColor: Colors.textTertiary,
        tabBarStyle: {
          backgroundColor: Colors.card,
          borderTopColor: Colors.cardBorder,
          borderTopWidth: 0.5,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '500' as const,
          letterSpacing: 0.18,
        },
      }}
    >
      <Tabs.Screen
        name="(home)"
        options={{
          title: 'Portfolio',
          tabBarIcon: ({ color, size, focused }) => (
            <TabGlyph focused={focused}>
              <LayoutDashboard size={size - 1} strokeWidth={focused ? 2.5 : 1.8} color={color} />
            </TabGlyph>
          ),
        }}
      />
      <Tabs.Screen
        name="holdings"
        options={{
          title: 'Holdings',
          tabBarIcon: ({ color, size, focused }) => (
            <TabGlyph focused={focused}>
              <Layers size={size - 1} strokeWidth={focused ? 2.5 : 1.8} color={color} />
            </TabGlyph>
          ),
        }}
      />
      <Tabs.Screen
        name="rates"
        options={{
          title: 'Rates',
          tabBarIcon: ({ color, size, focused }) => (
            <TabGlyph focused={focused}>
              <BarChart3 size={size - 1} strokeWidth={focused ? 2.5 : 1.8} color={color} />
            </TabGlyph>
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ color, size, focused }) => (
            <TabGlyph focused={focused}>
              <Settings size={size - 1} strokeWidth={focused ? 2.5 : 1.8} color={color} />
            </TabGlyph>
          ),
        }}
      />
    </Tabs>
  );
}
