import { Ionicons } from '@expo/vector-icons'
import { Tabs } from 'expo-router'
import { View } from 'react-native'
import { KonektaHeader } from '@/components/konekta/header'
import { C } from '@/components/konekta/ui'

export default function TabLayout() {
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <KonektaHeader />
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: C.green,
          tabBarInactiveTintColor: C.muted,
          tabBarStyle: { backgroundColor: '#fff', borderTopColor: C.border, height: 60, paddingBottom: 6 },
          tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{ tabBarItemStyle: { display: 'none' } }}
        />
        <Tabs.Screen
          name="balance"
          options={{
            title: 'Balance',
            tabBarIcon: ({ color, size }) => <Ionicons name="wallet-outline" size={size} color={color as string} />,
          }}
        />
        <Tabs.Screen
          name="send"
          options={{
            title: 'Send',
            tabBarIcon: ({ color, size }) => <Ionicons name="send-outline" size={size} color={color as string} />,
          }}
        />
        <Tabs.Screen
          name="receive"
          options={{
            title: 'Receive',
            tabBarIcon: ({ color, size }) => <Ionicons name="qr-code-outline" size={size} color={color as string} />,
          }}
        />
        <Tabs.Screen
          name="merchant"
          options={{
            title: 'Merchant',
            tabBarIcon: ({ color, size }) => <Ionicons name="storefront-outline" size={size} color={color as string} />,
          }}
        />
        <Tabs.Screen
          name="history"
          options={{
            title: 'History',
            tabBarIcon: ({ color, size }) => <Ionicons name="time-outline" size={size} color={color as string} />,
          }}
        />
      </Tabs>
    </View>
  )
}
