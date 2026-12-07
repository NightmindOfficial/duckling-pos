{{flutter_js}}
{{flutter_build_config}}

Promise.resolve(window.ducklingBoot?.painted)
  .then(() => _flutter.loader.load({
    onEntrypointLoaded: async (engineInitializer) => {
      try {
        const appRunner = await engineInitializer.initializeEngine();
        await appRunner.runApp();
      } catch (error) {
        window.ducklingBoot?.fail();
        console.error('Operations startup failed', error);
      }
    },
  }))
  .catch((error) => {
    window.ducklingBoot?.fail();
    console.error('Operations startup failed', error);
  });
