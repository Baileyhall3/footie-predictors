import { supabase } from "../supabase";

/*
 * supabase-dataobject-core has no realtime support (yet), so new notifications still
 * arrive over a Supabase realtime channel. The channel no longer keeps its own copy of
 * the notifications: it only tells the caller that one arrived, and the caller
 * (dataObjectStore) refreshes the myNotifications data object.
 */

let channel: ReturnType<typeof supabase.channel> | null = null;

export const realtimeNotificationsService = {
    startNotificationsRealtime(userId: string, onInsert: (notification: any) => void) {
        if (channel) return;

        channel = supabase
            .channel('user-notifications')
            .on(
                'postgres_changes',
                {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'notifications',
                    filter: `user_id=eq.${userId}`,
                },
                payload => onInsert(payload.new)
            )
            .subscribe();
    },

    stopNotificationsRealtime() {
        if (!channel) return;
        supabase.removeChannel(channel);
        channel = null;
    }
}
