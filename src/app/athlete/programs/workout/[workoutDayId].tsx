import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    Modal,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from "react-native";

import { useVideoPlayer, VideoView } from "expo-video";
import { useAuth } from "../../../../contexts/AuthContext";
import { supabase } from "../../../../lib/supabase";

type WorkoutDay = {
  id: string;
  title: string;
  week_number: number;
  day_number: number;
  notes: string | null;
};

type WorkoutExercise = {
  id: string;
  exercise_id: string;
  position: number;
  sets: number | null;
  reps: string | null;
  distance_meters: number | null;
  duration_seconds: number | null;
  rest_seconds: number | null;
  notes: string | null;
};

type LibraryExercise = {
  id: string;
  name: string;
  instructions: string | null;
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
          style={styles.closePlayerButton}
          onPress={onClose}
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

export default function AthleteWorkoutDay() {
  const router = useRouter();

  const { workoutDayId } = useLocalSearchParams<{
    workoutDayId: string;
  }>();

  const { user, loading: authLoading } = useAuth();

  const [day, setDay] = useState<WorkoutDay | null>(null);
  const [exercises, setExercises] = useState<WorkoutExercise[]>([]);
  const [library, setLibrary] = useState<LibraryExercise[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [playingVideo, setPlayingVideo] = useState<{
    url: string;
    exerciseName: string;
  } | null>(null);

  const [loadingVideoId, setLoadingVideoId] = useState<string | null>(null);
  async function handleWatchTutorial(
    workoutExerciseId: string,
    exerciseId: string,
    exerciseName: string,
  ) {
    if (!user?.id || loadingVideoId) return;

    setLoadingVideoId(workoutExerciseId);

    try {
      // Find the most recently uploaded tutorial for this exercise.
      const { data: video, error: videoError } = await supabase
        .from("exercise_videos")
        .select("storage_path")
        .eq("exercise_id", exerciseId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (videoError) throw videoError;

      if (!video) {
        Alert.alert(
          "No Tutorial Yet",
          "Your coach hasn't added a tutorial for this exercise.",
        );
        return;
      }

      // Generate a temporary link to the private video.
      const { data, error: urlError } = await supabase.storage
        .from("exercise-tutorials")
        .createSignedUrl(video.storage_path, 60 * 60);

      if (urlError) throw urlError;

      if (!data?.signedUrl) {
        throw new Error("Could not create a video link.");
      }

      setPlayingVideo({
        url: data.signedUrl,
        exerciseName,
      });
    } catch (error) {
      console.error("Athlete tutorial error:", error);

      Alert.alert(
        "Unable to Play Tutorial",
        "Please check your connection and try again.",
      );
    } finally {
      setLoadingVideoId(null);
    }
  }
  const loadWorkout = useCallback(async () => {
    if (authLoading) return;

    if (!user?.id || !workoutDayId) {
      setDay(null);
      setExercises([]);
      setLibrary([]);
      setErrorMessage("Unable to access this workout.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage("");

    try {
      // RLS restricts this to an assigned workout day.
      const { data: dayData, error: dayError } = await supabase
        .from("workout_days")
        .select("id, title, week_number, day_number, notes")
        .eq("id", workoutDayId)
        .maybeSingle();

      if (dayError) throw dayError;

      if (!dayData) {
        setDay(null);
        setExercises([]);
        setLibrary([]);
        setErrorMessage("Workout not found or you don't have access to it.");
        return;
      }

      const { data: exerciseData, error: exerciseError } = await supabase
        .from("workout_exercises")
        .select(
          "id, exercise_id, position, sets, reps, distance_meters, duration_seconds, rest_seconds, notes",
        )
        .eq("workout_day_id", workoutDayId)
        .order("position", { ascending: true });

      if (exerciseError) throw exerciseError;

      const exerciseRows = exerciseData ?? [];
      const exerciseIds = [
        ...new Set(exerciseRows.map((exercise) => exercise.exercise_id)),
      ];

      let libraryRows: LibraryExercise[] = [];

      if (exerciseIds.length > 0) {
        const { data: libraryData, error: libraryError } = await supabase
          .from("exercise_library")
          .select("id, name, instructions")
          .in("id", exerciseIds);

        if (libraryError) throw libraryError;

        libraryRows = libraryData ?? [];

        // Avoid presenting missing permissions as an empty workout.
        if (libraryRows.length !== exerciseIds.length) {
          throw new Error("Some exercise details could not be loaded.");
        }
      }

      setDay(dayData);
      setExercises(exerciseRows);
      setLibrary(libraryRows);
    } catch (error) {
      console.error("Load athlete workout error:", error);
      setDay(null);
      setExercises([]);
      setLibrary([]);
      setErrorMessage("Unable to load this workout.");
    } finally {
      setLoading(false);
    }
  }, [authLoading, user?.id, workoutDayId]);

  useFocusEffect(
    useCallback(() => {
      loadWorkout();
    }, [loadWorkout]),
  );

  if (authLoading || loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#41e6b4" />
        <Text style={styles.loadingText}>Loading workout...</Text>
      </View>
    );
  }

  if (errorMessage || !day) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>
          {errorMessage || "Workout not found."}
        </Text>

        <Pressable onPress={loadWorkout}>
          <Text style={styles.actionText}>TRY AGAIN</Text>
        </Pressable>

        <Pressable onPress={() => router.back()}>
          <Text style={styles.actionText}>BACK TO PROGRAM</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Pressable onPress={() => router.back()}>
        <Text style={styles.backText}>← BACK TO PROGRAM</Text>
      </Pressable>

      <Text style={styles.dayLabel}>
        WEEK {day.week_number} · DAY {day.day_number}
      </Text>

      <Text style={styles.title}>{day.title}</Text>

      {!!day.notes && <Text style={styles.description}>{day.notes}</Text>}

      <Text style={styles.sectionTitle}>EXERCISES ({exercises.length})</Text>

      {exercises.length === 0 ? (
        <Text style={styles.emptyText}>
          Your coach hasn't added exercises to this workout yet.
        </Text>
      ) : (
        exercises.map((exercise) => {
          const details = library.find(
            (item) => item.id === exercise.exercise_id,
          );

          return (
            <View key={exercise.id} style={styles.exerciseCard}>
              <Text style={styles.exerciseName}>
                {exercise.position}. {details?.name ?? "Exercise"}
              </Text>

              {exercise.sets !== null && (
                <Text style={styles.exerciseDetail}>Sets: {exercise.sets}</Text>
              )}

              {!!exercise.reps && (
                <Text style={styles.exerciseDetail}>Reps: {exercise.reps}</Text>
              )}

              {exercise.distance_meters !== null && (
                <Text style={styles.exerciseDetail}>
                  Distance: {exercise.distance_meters} m
                </Text>
              )}

              {exercise.duration_seconds !== null && (
                <Text style={styles.exerciseDetail}>
                  Duration: {exercise.duration_seconds} sec
                </Text>
              )}

              {exercise.rest_seconds !== null && (
                <Text style={styles.exerciseDetail}>
                  Rest: {exercise.rest_seconds} sec
                </Text>
              )}

              {!!exercise.notes && (
                <Text style={styles.exerciseDetail}>
                  Coach's notes: {exercise.notes}
                </Text>
              )}

              {!!details?.instructions && (
                <Text style={styles.exerciseDetail}>
                  Instructions: {details.instructions}
                </Text>
              )}

              <Pressable
                style={styles.watchButton}
                disabled={loadingVideoId !== null}
                onPress={() =>
                  handleWatchTutorial(
                    exercise.id,
                    exercise.exercise_id,
                    details?.name ?? "Exercise",
                  )
                }
                accessibilityRole="button"
                accessibilityLabel={`Watch ${
                  details?.name ?? "exercise"
                } tutorial`}
              >
                {loadingVideoId === exercise.id ? (
                  <ActivityIndicator color="#41e6b4" />
                ) : (
                  <Text style={styles.watchButtonText}>▶ WATCH TUTORIAL</Text>
                )}
              </Pressable>
            </View>
          );
        })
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
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  loadingText: {
    color: "#41e6b4",
    marginTop: 12,
  },
  errorText: {
    color: "#ff7777",
    textAlign: "center",
    marginBottom: 20,
  },
  actionText: {
    color: "#41e6b4",
    fontWeight: "bold",
    marginTop: 16,
  },
  backText: {
    color: "#41e6b4",
    fontWeight: "bold",
    marginBottom: 24,
  },
  dayLabel: {
    color: "#41e6b4",
    fontSize: 13,
    fontWeight: "bold",
  },
  title: {
    color: "#ffffff",
    fontSize: 27,
    fontWeight: "900",
    marginTop: 8,
  },
  description: {
    color: "#aab7b1",
    fontSize: 14,
    marginTop: 12,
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
  },
  exerciseDetail: {
    color: "#aab7b1",
    fontSize: 14,
    marginTop: 8,
  },
  comingSoon: {
    color: "#777777",
    fontSize: 12,
    marginTop: 16,
  },
  emptyText: {
    color: "#999999",
    textAlign: "center",
    marginTop: 24,
  },
  watchButton: {
    borderWidth: 1,
    borderColor: "#41e6b4",
    borderRadius: 8,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginTop: 16,
    alignItems: "center",
  },

  watchButtonText: {
    color: "#41e6b4",
    fontSize: 13,
    fontWeight: "bold",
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
});
