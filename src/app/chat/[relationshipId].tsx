import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { useAuth } from "../../contexts/AuthContext";
import { supabase } from "../../lib/supabase";

type ChatMessage = {
  id: string;
  sender_id: string;
  body: string;
  created_at: string;
};

export default function ConversationScreen() {
  const router = useRouter();
  const { relationshipId, otherPersonName } = useLocalSearchParams<{
    relationshipId: string;
    otherPersonName?: string;
  }>();

  const { user, loading: authLoading } = useAuth();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messageText, setMessageText] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const loadMessages = useCallback(async () => {
    if (authLoading) return;

    if (!user?.id || !relationshipId) {
      setMessages([]);
      setErrorMessage("Unable to access this conversation.");
      setLoading(false);
      return;
    }

    try {
      // Confirm that this user belongs to the active connection.
      const { data: relationship, error: relationshipError } = await supabase
        .from("coach_athletes")
        .select("id, coach_id, athlete_id")
        .eq("id", relationshipId)
        .eq("status", "active")
        .maybeSingle();

      if (relationshipError) throw relationshipError;

      if (
        !relationship ||
        (relationship.coach_id !== user.id &&
          relationship.athlete_id !== user.id)
      ) {
        setMessages([]);
        setErrorMessage("This conversation is not available.");
        return;
      }

      const { data, error } = await supabase
        .from("coach_athlete_messages")
        .select("id, sender_id, body, created_at")
        .eq("relationship_id", relationshipId)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true });

      if (error) throw error;

      const loadedMessages = data ?? [];

      setMessages(loadedMessages);
      setErrorMessage("");

      // Record the newest message this user has loaded.
      if (loadedMessages.length > 0) {
        const latestMessage = loadedMessages[loadedMessages.length - 1];

        const { error: receiptError } = await supabase
          .from("chat_read_receipts")
          .upsert(
            {
              relationship_id: relationshipId,
              user_id: user.id,
              last_read_at: latestMessage.created_at,
            },
            { onConflict: "relationship_id,user_id" },
          );

        if (receiptError) {
          console.error("Save chat read receipt error:", receiptError);
        }
      }
    } catch (error) {
      console.error("Load conversation error:", error);
      setErrorMessage("Unable to load this conversation.");
    } finally {
      setLoading(false);
    }
  }, [authLoading, relationshipId, user?.id]);

  useFocusEffect(
    useCallback(() => {
      loadMessages();

      const interval = setInterval(() => {
        loadMessages();
      }, 5000);

      return () => clearInterval(interval);
    }, [loadMessages]),
  );

  const sendMessage = async () => {
    const trimmedMessage = messageText.trim();

    if (!trimmedMessage || sending || !user?.id || !relationshipId) {
      return;
    }

    setSending(true);

    try {
      const { error } = await supabase.from("coach_athlete_messages").insert({
        relationship_id: relationshipId,
        sender_id: user.id,
        body: trimmedMessage,
      });

      if (error) throw error;

      setMessageText("");
      await loadMessages();
    } catch (error) {
      console.error("Send message error:", error);
      Alert.alert(
        "Unable to Send",
        "Your message could not be sent. Please try again.",
      );
    } finally {
      setSending(false);
    }
  };

  if (authLoading || loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#41e6b4" />
        <Text style={styles.mutedText}>Loading conversation...</Text>
      </View>
    );
  }

  if (errorMessage) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>{errorMessage}</Text>

        <Pressable onPress={loadMessages}>
          <Text style={styles.actionText}>TRY AGAIN</Text>
        </Pressable>

        <Pressable onPress={() => router.back()}>
          <Text style={styles.actionText}>GO BACK</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={styles.header}>
        <Pressable onPress={() => router.back()}>
          <Text style={styles.backText}>← BACK</Text>
        </Pressable>

        <Text style={styles.title}>MESSAGES</Text>
      </View>

      <ScrollView
        style={styles.messageList}
        contentContainerStyle={styles.messageContent}
        keyboardShouldPersistTaps="handled"
      >
        {messages.length === 0 ? (
          <Text style={styles.emptyText}>
            No messages yet. Start the conversation!
          </Text>
        ) : (
          messages.map((message) => {
            const isMine = message.sender_id === user?.id;

            return (
              <View
                key={message.id}
                style={[
                  styles.message,
                  isMine ? styles.myMessage : styles.theirMessage,
                ]}
              >
                <Text style={styles.senderLabel}>
                  {isMine ? "YOU" : otherPersonName || "THEM"}
                </Text>

                <Text style={styles.messageText}>{message.body}</Text>

                <Text style={styles.messageTime}>
                  {new Date(message.created_at).toLocaleString()}
                </Text>
              </View>
            );
          })
        )}
      </ScrollView>

      <View style={styles.composer}>
        <TextInput
          style={styles.input}
          value={messageText}
          onChangeText={setMessageText}
          placeholder="Write a message..."
          placeholderTextColor="#87938e"
          multiline
          maxLength={4000}
          editable={!sending}
        />

        <Pressable
          style={[
            styles.sendButton,
            (!messageText.trim() || sending) && styles.disabledButton,
          ]}
          onPress={sendMessage}
          disabled={!messageText.trim() || sending}
        >
          <Text style={styles.sendText}>{sending ? "SENDING..." : "SEND"}</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#080b0b",
  },
  centered: {
    flex: 1,
    backgroundColor: "#080b0b",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  header: {
    paddingHorizontal: 24,
    paddingTop: 60,
    paddingBottom: 18,
    borderBottomWidth: 1,
    borderBottomColor: "#293232",
  },
  backText: {
    color: "#41e6b4",
    fontWeight: "bold",
    marginBottom: 16,
  },
  title: {
    color: "#ffffff",
    fontSize: 26,
    fontWeight: "900",
  },
  messageList: {
    flex: 1,
  },
  messageContent: {
    padding: 20,
    paddingBottom: 30,
  },
  emptyText: {
    color: "#aab7b1",
    textAlign: "center",
    marginTop: 30,
  },
  message: {
    maxWidth: "85%",
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
  },
  myMessage: {
    alignSelf: "flex-end",
    backgroundColor: "#174b3f",
  },
  theirMessage: {
    alignSelf: "flex-start",
    backgroundColor: "#17201e",
    borderWidth: 1,
    borderColor: "#293232",
  },
  senderLabel: {
    color: "#41e6b4",
    fontSize: 11,
    fontWeight: "bold",
    marginBottom: 6,
  },
  messageText: {
    color: "#ffffff",
    fontSize: 16,
  },
  messageTime: {
    color: "#aab7b1",
    fontSize: 11,
    marginTop: 8,
  },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    padding: 16,
    paddingBottom: 30,
    borderTopWidth: 1,
    borderTopColor: "#293232",
  },
  input: {
    flex: 1,
    minHeight: 48,
    maxHeight: 120,
    color: "#ffffff",
    backgroundColor: "#111717",
    borderWidth: 1,
    borderColor: "#293232",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  sendButton: {
    backgroundColor: "#41e6b4",
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 15,
    marginLeft: 10,
  },
  disabledButton: {
    opacity: 0.5,
  },
  sendText: {
    color: "#080b0b",
    fontWeight: "bold",
  },
  mutedText: {
    color: "#aab7b1",
    marginTop: 12,
  },
  errorText: {
    color: "#ff7777",
    textAlign: "center",
  },
  actionText: {
    color: "#41e6b4",
    fontWeight: "bold",
    marginTop: 18,
  },
});
