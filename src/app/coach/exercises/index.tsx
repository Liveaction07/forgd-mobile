import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { File } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { useVideoPlayer, VideoView } from "expo-video";
import { useAuth } from "../../../contexts/AuthContext";
import { supabase } from "../../../lib/supabase";
type Exercise = {
  id: string;
  name: string;
  description: string | null;
  muscle_group: string | null;
  equipment: string | null;
  instructions: string | null;
  is_archived: boolean;
};

type TutorialPlayerProps = {
  videoUrl: string;
  exerciseName: string;
  onClose: () => void;
};

function TutorialPlayer({
  videoUrl,
  exerciseName,
  onClose,
}: TutorialPlayerProps) {
  const player = useVideoPlayer(videoUrl, (videoPlayer) => {
    videoPlayer.play();
  });

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <View style={styles.playerScreen}>
        <Pressable
          onPress={onClose}
          style={styles.closePlayerButton}
          accessibilityRole="button"
          accessibilityLabel="Close tutorial video"
        >
          <Text style={styles.closePlayerText}>← CLOSE VIDEO</Text>
        </Pressable>

        <Text style={styles.playerTitle}>{exerciseName} Tutorial</Text>

        <VideoView
          style={styles.videoPlayer}
          player={player}
          nativeControls
          contentFit="contain"
        />
      </View>
    </Modal>
  );
}

export default function ExerciseLibrary() {
  const router = useRouter();
  const fetchRequestRef = useRef(0);
  const { user, loading: authLoading } = useAuth();

  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingExerciseId, setUploadingExerciseId] = useState<string | null>(
    null,
  );
  const [errorMessage, setErrorMessage] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [muscleGroup, setMuscleGroup] = useState("");
  const [equipment, setEquipment] = useState("");
  const [instructions, setInstructions] = useState("");
  const [playingVideo, setPlayingVideo] = useState<{
    url: string;
    exerciseName: string;
  } | null>(null);

  const [editingExerciseId, setEditingExerciseId] = useState<string | null>(
    null,
  );
  const [loadingVideoId, setLoadingVideoId] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [archivingId, setArchivingId] = useState<string | null>(null);
  const fetchExercises = useCallback(async () => {
    if (authLoading) return;

    const requestId = ++fetchRequestRef.current;

    if (!user?.id) {
      setExercises([]);
      setErrorMessage("");
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage("");

    try {
      const { data, error } = await supabase
        .from("exercise_library")
        .select(
          "id, name, description, muscle_group, equipment, instructions, is_archived",
        )
        .eq("coach_id", user.id)
        .eq("is_archived", showArchived)
        .order("created_at", { ascending: false });

      if (error) throw error;

      // Only the newest request is allowed to update the list.
      if (requestId === fetchRequestRef.current) {
        setExercises(data ?? []);
      }
    } catch (error) {
      console.error("Load exercises error:", error);

      if (requestId === fetchRequestRef.current) {
        setExercises([]);
        setErrorMessage("Unable to load your exercises.");
      }
    } finally {
      if (requestId === fetchRequestRef.current) {
        setLoading(false);
      }
    }
  }, [user?.id, authLoading, showArchived]);

  useFocusEffect(
    useCallback(() => {
      fetchExercises();
    }, [fetchExercises]),
  );
  function handleEditExercise(exercise: Exercise) {
    setEditingExerciseId(exercise.id);

    setName(exercise.name);
    setDescription(exercise.description ?? "");
    setMuscleGroup(exercise.muscle_group ?? "");
    setEquipment(exercise.equipment ?? "");
    setInstructions(exercise.instructions ?? "");

    setShowForm(true);
  }

  function handleCancelExerciseForm() {
    setEditingExerciseId(null);

    setName("");
    setDescription("");
    setMuscleGroup("");
    setEquipment("");
    setInstructions("");

    setShowForm(false);
  }

  async function handleArchiveChange(exercise: Exercise) {
    if (!user?.id || archivingId) return;

    const newArchivedValue = !exercise.is_archived;

    setArchivingId(exercise.id);

    try {
      const { data, error } = await supabase
        .from("exercise_library")
        .update({ is_archived: newArchivedValue })
        .eq("id", exercise.id)
        .eq("coach_id", user.id)
        .eq("is_archived", exercise.is_archived)
        .select("id")
        .maybeSingle();

      if (error) throw error;

      if (!data) {
        throw new Error("Exercise was not found or has changed.");
      }

      // Close the form if this exercise was being edited.
      if (editingExerciseId === exercise.id) {
        handleCancelExerciseForm();
      }

      await fetchExercises();

      Alert.alert(
        newArchivedValue ? "Exercise Archived" : "Exercise Restored",
        newArchivedValue
          ? "The exercise remains in existing workouts but won't appear in the picker for new workouts."
          : "The exercise is available for new workouts again.",
      );
    } catch (error) {
      console.error("Archive exercise error:", error);

      Alert.alert("Unable to Update Exercise", "Please try again.");
    } finally {
      setArchivingId(null);
    }
  }

  function confirmArchiveChange(exercise: Exercise) {
    const restoring = exercise.is_archived;

    Alert.alert(
      restoring ? "Restore Exercise?" : "Archive Exercise?",
      restoring
        ? "This exercise will be available for new workouts again."
        : "It will remain in existing workouts and history, but won't be available to add to new workouts.",
      [
        { text: "CANCEL", style: "cancel" },
        {
          text: restoring ? "RESTORE" : "ARCHIVE",
          onPress: () => {
            handleArchiveChange(exercise);
          },
        },
      ],
    );
  }
  async function handleCreateExercise() {
    if (!user?.id || saving) return;

    const exerciseName = name.trim();

    if (!exerciseName) {
      Alert.alert("Missing Exercise Name", "Please enter an exercise name.");
      return;
    }

    setSaving(true);

    try {
      const exerciseDetails = {
        name: exerciseName,
        description: description.trim() || null,
        muscle_group: muscleGroup.trim() || null,
        equipment: equipment.trim() || null,
        instructions: instructions.trim() || null,
      };

      if (editingExerciseId) {
        // Update only an exercise belonging to this coach.
        const { data, error } = await supabase
          .from("exercise_library")
          .update(exerciseDetails)
          .eq("id", editingExerciseId)
          .eq("coach_id", user.id)
          .select("id")
          .maybeSingle();

        if (error) throw error;

        if (!data) {
          throw new Error("Exercise was not found or could not be updated.");
        }
      } else {
        // Create a new exercise for this coach.
        const { error } = await supabase.from("exercise_library").insert({
          coach_id: user.id,
          ...exerciseDetails,
        });

        if (error) throw error;
      }

      const wasEditing = editingExerciseId !== null;

      handleCancelExerciseForm();
      await fetchExercises();

      Alert.alert(
        wasEditing ? "Exercise Updated" : "Exercise Created",
        wasEditing
          ? "Your exercise changes have been saved."
          : "Your exercise has been added to the library.",
      );
    } catch (error) {
      console.error("Save exercise error:", error);

      Alert.alert("Unable to Save Exercise", "Please try again.");
    } finally {
      setSaving(false);
    }
  }
  async function handleUploadVideo(exercise: Exercise) {
    if (!user?.id || uploadingExerciseId) return;

    try {
      // Request access to the phone's video library.
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          "Permission Required",
          "Please allow access to your videos.",
        );
        return;
      }

      // Let the coach choose a video.
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["videos"],
        allowsEditing: false,
        allowsMultipleSelection: false,
      });

      if (result.canceled || !result.assets?.length) {
        return;
      }

      const asset = result.assets[0];

      const file = new File(asset.uri);
      console.log("VIDEO SIZE CHECK:", {
        fileName: asset.fileName,
        pickerSizeBytes: asset.fileSize,
        fileSizeBytes: file.size,
        fileSizeMB: file.size / (1024 * 1024),
        mimeType: asset.mimeType,
        duration: asset.duration,
      });

      // Initial limit: 20 MB per video.
      const MAX_SIZE = 20 * 1024 * 1024;

      if (file.size > MAX_SIZE) {
        Alert.alert(
          "Video Too Large",
          "Please select a video smaller than 20 MB.",
        );
        return;
      }

      // Only accept MP4 and MOV files for this first version.
      const fileName = asset.fileName?.toLowerCase() ?? "";

      const isMov =
        asset.mimeType === "video/quicktime" || fileName.endsWith(".mov");

      const isMp4 = asset.mimeType === "video/mp4" || fileName.endsWith(".mp4");

      if (!isMov && !isMp4) {
        Alert.alert("Unsupported Video", "Please select an MP4 or MOV video.");
        return;
      }

      setUploadingExerciseId(exercise.id);

      const extension = isMov ? "mov" : "mp4";
      const contentType = isMov ? "video/quicktime" : "video/mp4";

      // Generate a unique filename within this coach's exercise.
      const uniqueName = `${Date.now()}-${Math.random()
        .toString(36)
        .slice(2)}.${extension}`;

      const storagePath = `${user.id}/${exercise.id}/${uniqueName}`;

      // Read the selected video into an ArrayBuffer.
      const fileData = await file.arrayBuffer();

      // Upload the actual video.
      const { error: uploadError } = await supabase.storage
        .from("exercise-tutorials")
        .upload(storagePath, fileData, {
          contentType,
          upsert: false,
        });

      if (uploadError) throw uploadError;

      // Save video metadata in PostgreSQL.
      const { error: databaseError } = await supabase
        .from("exercise_videos")
        .insert({
          exercise_id: exercise.id,
          title: `${exercise.name} Tutorial`,
          storage_path: storagePath,
          duration_seconds:
            asset.duration != null ? Math.round(asset.duration) : null,
        });

      if (databaseError) {
        // Remove the uploaded file if saving metadata fails.
        const { error: cleanupError } = await supabase.storage
          .from("exercise-tutorials")
          .remove([storagePath]);

        if (cleanupError) {
          console.error("Video cleanup failed:", cleanupError);
        }

        throw databaseError;
      }

      Alert.alert(
        "Upload Successful",
        `Tutorial uploaded for ${exercise.name}.`,
      );
    } catch (error) {
      console.error("Video upload error:", error);

      Alert.alert("Upload Failed", "Unable to upload the exercise video.");
    } finally {
      setUploadingExerciseId(null);
    }
  }
  async function handleWatchTutorial(exercise: Exercise) {
    if (!user?.id || loadingVideoId) return;

    setLoadingVideoId(exercise.id);

    try {
      // Find the most recently uploaded tutorial for this exercise.
      const { data: video, error: videoError } = await supabase
        .from("exercise_videos")
        .select("storage_path")
        .eq("exercise_id", exercise.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (videoError) throw videoError;

      if (!video) {
        Alert.alert(
          "No Tutorial Yet",
          "Upload a tutorial video for this exercise first.",
        );
        return;
      }

      // Create a temporary URL for the private video.
      const { data, error: urlError } = await supabase.storage
        .from("exercise-tutorials")
        .createSignedUrl(video.storage_path, 60 * 60);

      if (urlError) throw urlError;

      if (!data?.signedUrl) {
        throw new Error("Could not create a video link.");
      }

      setPlayingVideo({
        url: data.signedUrl,
        exerciseName: exercise.name,
      });
    } catch (error) {
      console.error("Watch tutorial error:", error);

      Alert.alert(
        "Unable to Play Tutorial",
        "Check your connection and try again.",
      );
    } finally {
      setLoadingVideoId(null);
    }
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Pressable onPress={() => router.back()}>
        <Text style={styles.backText}>← BACK TO DASHBOARD</Text>
      </Pressable>

      <Text style={styles.title}>EXERCISE LIBRARY</Text>
      <Text style={styles.subtitle}>
        Create exercises for your training programs.
      </Text>

      <Pressable
        style={styles.createButton}
        disabled={saving}
        onPress={() => {
          if (showForm) {
            handleCancelExerciseForm();
          } else {
            setShowForm(true);
          }
        }}
      >
        <Text style={styles.createButtonText}>
          {showForm ? "CANCEL" : "+ CREATE EXERCISE"}
        </Text>
      </Pressable>

      {showForm && (
        <View style={styles.form}>
          <Text style={styles.label}>Exercise Name *</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="e.g. Barbell Squat"
            placeholderTextColor="#777"
          />

          <Text style={styles.label}>Description</Text>
          <TextInput
            style={styles.input}
            value={description}
            onChangeText={setDescription}
            placeholder="Short exercise description"
            placeholderTextColor="#777"
          />

          <Text style={styles.label}>Muscle Group</Text>
          <TextInput
            style={styles.input}
            value={muscleGroup}
            onChangeText={setMuscleGroup}
            placeholder="e.g. Legs"
            placeholderTextColor="#777"
          />

          <Text style={styles.label}>Equipment</Text>
          <TextInput
            style={styles.input}
            value={equipment}
            onChangeText={setEquipment}
            placeholder="e.g. Barbell"
            placeholderTextColor="#777"
          />

          <Text style={styles.label}>Instructions</Text>
          <TextInput
            style={[styles.input, styles.multiline]}
            value={instructions}
            onChangeText={setInstructions}
            placeholder="Explain how to perform the exercise..."
            placeholderTextColor="#777"
            multiline
            textAlignVertical="top"
          />

          <Pressable
            style={[styles.saveButton, saving && styles.disabled]}
            disabled={saving}
            onPress={handleCreateExercise}
          >
            {saving ? (
              <ActivityIndicator color="#080b0b" />
            ) : (
              <Text style={styles.saveButtonText}>
                {editingExerciseId ? "SAVE CHANGES" : "SAVE EXERCISE"}
              </Text>
            )}
          </Pressable>
        </View>
      )}

      <Text style={styles.sectionTitle}>
        {showArchived ? "ARCHIVED EXERCISES" : "MY EXERCISES"}
        {!authLoading && !loading && !errorMessage
          ? ` (${exercises.length})`
          : ""}
      </Text>

      <Pressable
        style={styles.archiveToggle}
        onPress={() => {
          // Ignore any request for the list we're leaving.
          fetchRequestRef.current += 1;
          setLoading(true);
          setShowArchived((current) => !current);
        }}
        disabled={archivingId !== null}
      >
        <Text style={styles.archiveToggleText}>
          {showArchived ? "VIEW ACTIVE EXERCISES" : "VIEW ARCHIVED EXERCISES"}
        </Text>
      </Pressable>
      {authLoading || loading ? (
        <ActivityIndicator
          color="#41e6b4"
          size="large"
          style={{ marginTop: 24 }}
        />
      ) : errorMessage ? (
        <View>
          <Text style={styles.errorText}>{errorMessage}</Text>

          <Pressable onPress={fetchExercises}>
            <Text style={styles.archiveToggleText}>TRY AGAIN</Text>
          </Pressable>
        </View>
      ) : exercises.length === 0 ? (
        <Text style={styles.emptyText}>
          {showArchived ? "No archived exercises." : "No active exercises yet."}
        </Text>
      ) : (
        exercises.map((exercise) => (
          <View key={exercise.id} style={styles.exerciseCard}>
            <Text style={styles.exerciseName}>{exercise.name}</Text>

            {!!exercise.muscle_group && (
              <Text style={styles.exerciseMeta}>
                Muscle Group: {exercise.muscle_group}
              </Text>
            )}

            {!!exercise.equipment && (
              <Text style={styles.exerciseMeta}>
                Equipment: {exercise.equipment}
              </Text>
            )}

            {!!exercise.description && (
              <Text style={styles.exerciseMeta}>{exercise.description}</Text>
            )}

            {!!exercise.instructions && (
              <Text style={styles.exerciseMeta}>
                Instructions: {exercise.instructions}
              </Text>
            )}
            {/* EDIT EXERCISE */}
            <Pressable
              style={styles.editExerciseButton}
              onPress={() => handleEditExercise(exercise)}
              disabled={saving}
              accessibilityRole="button"
              accessibilityLabel={`Edit ${exercise.name}`}
            >
              <Text style={styles.editExerciseButtonText}>EDIT EXERCISE</Text>
            </Pressable>

            {/* ARCHIVE OR RESTORE EXERCISE */}
            <Pressable
              style={[
                styles.archiveButton,
                archivingId !== null && styles.disabled,
              ]}
              onPress={() => confirmArchiveChange(exercise)}
              disabled={archivingId !== null}
              accessibilityRole="button"
              accessibilityLabel={`${
                exercise.is_archived ? "Restore" : "Archive"
              } ${exercise.name}`}
            >
              {archivingId === exercise.id ? (
                <ActivityIndicator color="#41e6b4" />
              ) : (
                <Text style={styles.archiveButtonText}>
                  {exercise.is_archived
                    ? "RESTORE EXERCISE"
                    : "ARCHIVE EXERCISE"}
                </Text>
              )}
            </Pressable>
            <Pressable
              style={[
                styles.videoButton,
                uploadingExerciseId === exercise.id && styles.disabled,
              ]}
              onPress={() => handleUploadVideo(exercise)}
              disabled={uploadingExerciseId !== null}
            >
              {uploadingExerciseId === exercise.id ? (
                <ActivityIndicator color="#080b0b" />
              ) : (
                <Text style={styles.videoButtonText}>+ UPLOAD TUTORIAL</Text>
              )}
            </Pressable>
            <Pressable
              style={styles.watchButton}
              onPress={() => handleWatchTutorial(exercise)}
              disabled={loadingVideoId !== null}
              accessibilityRole="button"
              accessibilityLabel={`Watch ${exercise.name} tutorial`}
            >
              {loadingVideoId === exercise.id ? (
                <ActivityIndicator color="#41e6b4" />
              ) : (
                <Text style={styles.watchButtonText}>▶ WATCH TUTORIAL</Text>
              )}
            </Pressable>
          </View>
        ))
      )}
      {playingVideo && (
        <TutorialPlayer
          videoUrl={playingVideo.url}
          exerciseName={playingVideo.exerciseName}
          onClose={() => setPlayingVideo(null)}
        />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#080b0b",
  },
  content: {
    padding: 24,
    paddingTop: 60,
    paddingBottom: 60,
  },
  centered: {
    flex: 1,
    backgroundColor: "#080b0b",
    justifyContent: "center",
    alignItems: "center",
  },
  backText: {
    color: "#41e6b4",
    fontWeight: "bold",
    marginBottom: 24,
  },
  title: {
    color: "#ffffff",
    fontSize: 27,
    fontWeight: "900",
  },
  subtitle: {
    color: "#aab7b1",
    fontSize: 14,
    marginTop: 10,
    marginBottom: 24,
  },
  createButton: {
    backgroundColor: "#41e6b4",
    borderRadius: 9,
    padding: 16,
    alignItems: "center",
  },
  createButtonText: {
    color: "#080b0b",
    fontWeight: "bold",
  },
  form: {
    backgroundColor: "#111717",
    borderRadius: 12,
    padding: 18,
    marginTop: 18,
  },
  label: {
    color: "#ffffff",
    fontWeight: "bold",
    marginTop: 14,
    marginBottom: 8,
  },
  input: {
    backgroundColor: "#080b0b",
    borderWidth: 1,
    borderColor: "#293232",
    borderRadius: 8,
    padding: 14,
    color: "#ffffff",
  },
  multiline: {
    height: 110,
  },
  saveButton: {
    backgroundColor: "#41e6b4",
    borderRadius: 8,
    padding: 16,
    alignItems: "center",
    marginTop: 24,
  },
  saveButtonText: {
    color: "#080b0b",
    fontWeight: "bold",
  },
  disabled: {
    opacity: 0.5,
  },
  sectionTitle: {
    color: "#ffffff",
    fontSize: 20,
    fontWeight: "bold",
    marginTop: 36,
    marginBottom: 16,
  },
  exerciseCard: {
    backgroundColor: "#111717",
    borderWidth: 1,
    borderColor: "#293232",
    borderRadius: 12,
    padding: 18,
    marginBottom: 12,
  },
  exerciseName: {
    color: "#ffffff",
    fontSize: 17,
    fontWeight: "bold",
    marginBottom: 8,
  },
  exerciseMeta: {
    color: "#aab7b1",
    fontSize: 13,
    marginTop: 5,
  },
  videoPlaceholder: {
    color: "#41e6b4",
    fontSize: 12,
    marginTop: 16,
  },
  emptyText: {
    color: "#999999",
    textAlign: "center",
    marginTop: 24,
  },
  errorText: {
    color: "#ff7777",
    marginTop: 12,
  },
  videoButton: {
    backgroundColor: "#41e6b4",
    borderRadius: 8,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginTop: 16,
    alignItems: "center",
  },

  videoButtonText: {
    color: "#080b0b",
    fontSize: 13,
    fontWeight: "bold",
    letterSpacing: 1,
  },

  watchButton: {
    borderWidth: 1,
    borderColor: "#41e6b4",
    borderRadius: 8,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginTop: 10,
    alignItems: "center",
  },

  watchButtonText: {
    color: "#41e6b4",
    fontSize: 13,
    fontWeight: "bold",
    letterSpacing: 1,
  },

  playerScreen: {
    flex: 1,
    backgroundColor: "#080b0b",
    paddingHorizontal: 24,
    paddingTop: 60,
  },

  closePlayerButton: {
    alignSelf: "flex-start",
    paddingVertical: 12,
  },

  closePlayerText: {
    color: "#41e6b4",
    fontSize: 14,
    fontWeight: "bold",
  },

  playerTitle: {
    color: "#ffffff",
    fontSize: 22,
    fontWeight: "bold",
    marginTop: 20,
    marginBottom: 24,
  },

  videoPlayer: {
    width: "100%",
    height: 300,
    backgroundColor: "#000000",
  },
  editExerciseButton: {
    borderWidth: 1,
    borderColor: "#41e6b4",
    borderRadius: 8,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginTop: 16,
    alignItems: "center",
  },

  editExerciseButtonText: {
    color: "#41e6b4",
    fontSize: 13,
    fontWeight: "bold",
    letterSpacing: 1,
  },
  archiveToggle: {
    alignSelf: "flex-start",
    paddingVertical: 10,
    marginBottom: 10,
  },

  archiveToggleText: {
    color: "#41e6b4",
    fontSize: 12,
    fontWeight: "bold",
  },

  archiveButton: {
    borderWidth: 1,
    borderColor: "#41e6b4",
    borderRadius: 8,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginTop: 12,
    alignItems: "center",
  },

  archiveButtonText: {
    color: "#41e6b4",
    fontSize: 13,
    fontWeight: "bold",
    letterSpacing: 1,
  },
});
