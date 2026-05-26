import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import * as SQLite from "expo-sqlite";
import { useEffect, useState } from "react";
import { Alert, FlatList, StyleSheet, View } from "react-native";
import {
  Appbar,
  Button,
  List,
  PaperProvider,
  Switch,
  Text,
  MD3LightTheme as DefaultTheme,
} from "react-native-paper";
import myColors from "./assets/colors.json";
import myColorsDark from "./assets/colorsDark.json";

const DARK_MODE_STORAGE_KEY = "@my-location:dark-mode";
const DATABASE_NAME = "my-location.db";

let databasePromise = null;

async function initializeDatabase() {
  if (!databasePromise) {
    databasePromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DATABASE_NAME);

      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS locations (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          latitude REAL NOT NULL,
          longitude REAL NOT NULL,
          captured_at TEXT NOT NULL
        );
      `);

      return db;
    })().catch((error) => {
      databasePromise = null;
      throw error;
    });
  }

  return databasePromise;
}

function formatCoordinate(value) {
  return Number(value).toFixed(6);
}

export default function App() {
  const [isSwitchOn, setIsSwitchOn] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [locations, setLocations] = useState([]);

  const theme = {
    ...DefaultTheme,
    myOwnProperty: true,
    colors: isSwitchOn ? myColorsDark.colors : myColors.colors,
  };

  async function loadDarkMode() {
    try {
      const savedDarkMode = await AsyncStorage.getItem(DARK_MODE_STORAGE_KEY);

      if (savedDarkMode !== null) {
        setIsSwitchOn(JSON.parse(savedDarkMode));
      }
    } catch (error) {
      Alert.alert("Erro", "Nao foi possivel carregar o tema salvo.");
    }
  }

  async function onToggleSwitch() {
    const nextValue = !isSwitchOn;

    try {
      setIsSwitchOn(nextValue);
      await AsyncStorage.setItem(
        DARK_MODE_STORAGE_KEY,
        JSON.stringify(nextValue)
      );
    } catch (error) {
      setIsSwitchOn(!nextValue);
      Alert.alert("Erro", "Nao foi possivel salvar a preferencia de tema.");
    }
  }

  async function saveLocation(latitude, longitude) {
    const db = await initializeDatabase();

    await db.runAsync(
      "INSERT INTO locations (latitude, longitude, captured_at) VALUES (?, ?, ?)",
      latitude,
      longitude,
      new Date().toISOString()
    );
  }

  async function getLocation() {
    setIsLoading(true);

    try {
      const permission = await Location.requestForegroundPermissionsAsync();

      if (permission.status !== "granted") {
        Alert.alert(
          "Permissao negada",
          "Autorize a localizacao para capturar e salvar a sua posicao."
        );
        return;
      }

      const servicesEnabled = await Location.hasServicesEnabledAsync();

      if (!servicesEnabled) {
        Alert.alert(
          "Localizacao desativada",
          "Ative os servicos de localizacao do dispositivo para continuar."
        );
        return;
      }

      const currentLocation = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      await saveLocation(
        currentLocation.coords.latitude,
        currentLocation.coords.longitude
      );
      await loadLocations();
    } catch (error) {
      Alert.alert(
        "Erro",
        "Nao foi possivel capturar a localizacao neste momento."
      );
    } finally {
      setIsLoading(false);
    }
  }

  async function loadLocations() {
    try {
      const db = await initializeDatabase();
      const savedLocations = await db.getAllAsync(
        `SELECT id, latitude, longitude, captured_at AS capturedAt
         FROM locations
         ORDER BY id DESC`
      );

      setLocations(savedLocations);
    } catch (error) {
      Alert.alert("Erro", "Nao foi possivel carregar as localizacoes salvas.");
    }
  }

  useEffect(() => {
    async function initializeApp() {
      setIsLoading(true);

      try {
        await initializeDatabase();
        await loadDarkMode();
        await loadLocations();
      } finally {
        setIsLoading(false);
      }
    }

    initializeApp();
  }, []);

  return (
    <PaperProvider theme={theme}>
      <View
        style={[
          styles.screen,
          {
            backgroundColor: theme.colors.background,
          },
        ]}
      >
        <Appbar.Header>
          <Appbar.Content title="My Location" />
        </Appbar.Header>

        <View style={styles.content}>
          <View style={styles.containerDarkMode}>
            <Text variant="titleMedium">Dark Mode</Text>
            <Switch value={isSwitchOn} onValueChange={onToggleSwitch} />
          </View>

          <Button
            style={styles.containerButton}
            icon="map"
            mode="contained"
            loading={isLoading}
            disabled={isLoading}
            onPress={getLocation}
          >
            Capturar localizacao
          </Button>

          <FlatList
            style={styles.containerList}
            data={locations}
            keyExtractor={(item) => item.id.toString()}
            ListEmptyComponent={
              <Text style={styles.emptyText}>
                Nenhuma localizacao salva ate agora.
              </Text>
            }
            renderItem={({ item }) => (
              <List.Item
                title={`Localizacao ${item.id}`}
                description={`Latitude: ${formatCoordinate(
                  item.latitude
                )} | Longitude: ${formatCoordinate(item.longitude)}`}
              />
            )}
          />
        </View>
      </View>
    </PaperProvider>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    flex: 1,
  },
  containerDarkMode: {
    margin: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  containerButton: {
    margin: 10,
  },
  containerList: {
    margin: 10,
  },
  emptyText: {
    marginTop: 24,
    textAlign: "center",
  },
});
