import { type ReactNode, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Icon } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';

const C = Colors.dark;

/** A one-line row that opens its content in place (the website's pinned bars). */
export function PinRow({ icon, title, sub, children }: { icon: React.ComponentProps<typeof Icon>['name']; title: string; sub: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={[styles.pin, open && { borderColor: C.accent }]}>
      <Pressable onPress={() => setOpen(!open)} style={styles.head} accessibilityRole="button" accessibilityState={{ expanded: open }}>
        <Icon name={icon} size={20} />
        <View style={{ flex: 1 }}>
          <ThemedText style={{ fontWeight: 700 }}>{title}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {sub}
          </ThemedText>
        </View>
        <Icon name={open ? 'chevron.up' : 'chevron.down'} size={16} />
      </Pressable>
      {open ? <View style={styles.body}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pin: { backgroundColor: C.backgroundElement, borderWidth: 1, borderColor: C.border, borderRadius: 12, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingHorizontal: 12, paddingVertical: 10, minHeight: 56 },
  body: { paddingHorizontal: Spacing.two, paddingBottom: Spacing.two, gap: Spacing.two },
});
