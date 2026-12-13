const PLUGIN_ID = "gainshark";

/** range of the part above 100%, stored by GainShark per volume key */
const MIN_BOOST = 100;
const MAX_BOOST = 200;

/** master volume for all voices in percent, a factor on top of each volume */
const MAX_MASTER = 100;

const STORAGE_KEY = "gainshark-settings";

export { MAX_BOOST, MAX_MASTER, MIN_BOOST, PLUGIN_ID, STORAGE_KEY };
