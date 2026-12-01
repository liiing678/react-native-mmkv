
//
//  MMKVInstanceRegistry.hpp
//  react-native-mmkv
//
//  Tracks MMKV instances by ID along with their encryption keys.
//  Detects key rotation and triggers re-encryption when two callers
//  open the same mmap ID with different encryption keys.
//

#pragma once

#include "MMKVTypes.hpp"
#include <mutex>
#include <string>
#include <unordered_map>

namespace margelo::nitro::mmkv {

struct InstanceEntry {
  MMKV* instance;
  std::string encryptionKey;
  size_t refCount;
};

class MMKVInstanceRegistry final {
public:
  MMKVInstanceRegistry() = delete;
  ~MMKVInstanceRegistry() = delete;

  static void registerInstance(const std::string& mmkvID, MMKV* instance, const std::string& encryptionKey);
  static void unregisterInstance(const std::string& mmkvID);
  static std::string getEncryptionKey(const std::string& mmkvID);
  static void updateEncryptionKey(const std::string& mmkvID, const std::string& encryptionKey);
  static bool hasInstance(const std::string& mmkvID);
  static MMKV* getInstance(const std::string& mmkvID);

private:
  static std::mutex _mutex;
  static std::unordered_map<std::string, InstanceEntry> _instances;
};

} // namespace margelo::nitro::mmkv
