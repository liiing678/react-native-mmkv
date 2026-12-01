//
//  MMKVInstanceRegistry.cpp
//  react-native-mmkv
//

#include "MMKVInstanceRegistry.hpp"
#include <NitroModules/NitroLogger.hpp>

namespace margelo::nitro::mmkv {

std::mutex MMKVInstanceRegistry::_mutex;
std::unordered_map<std::string, InstanceEntry> MMKVInstanceRegistry::_instances;

void MMKVInstanceRegistry::registerInstance(const std::string& mmkvID, MMKV* instance, const std::string& encryptionKey) {
  std::lock_guard<std::mutex> lock(_mutex);
  auto it = _instances.find(mmkvID);
  if (it != _instances.end()) {
    it->second.refCount++;
  } else {
    _instances[mmkvID] = {instance, encryptionKey, 1};
  }
}

void MMKVInstanceRegistry::unregisterInstance(const std::string& mmkvID) {
  std::lock_guard<std::mutex> lock(_mutex);
  auto it = _instances.find(mmkvID);
  if (it == _instances.end()) {
    return;
  }
  it->second.refCount--;
  if (it->second.refCount == 0) {
    _instances.erase(it);
  }
}

std::string MMKVInstanceRegistry::getEncryptionKey(const std::string& mmkvID) {
  std::lock_guard<std::mutex> lock(_mutex);
  auto it = _instances.find(mmkvID);
  if (it != _instances.end()) {
    return it->second.encryptionKey;
  }
  return "";
}

void MMKVInstanceRegistry::updateEncryptionKey(const std::string& mmkvID, const std::string& encryptionKey) {
  std::lock_guard<std::mutex> lock(_mutex);
  auto it = _instances.find(mmkvID);
  if (it != _instances.end()) {
    it->second.encryptionKey = encryptionKey;
  }
}

bool MMKVInstanceRegistry::hasInstance(const std::string& mmkvID) {
  std::lock_guard<std::mutex> lock(_mutex);
  return _instances.find(mmkvID) != _instances.end();
}

MMKV* MMKVInstanceRegistry::getInstance(const std::string& mmkvID) {
  std::lock_guard<std::mutex> lock(_mutex);
  auto it = _instances.find(mmkvID);
  if (it != _instances.end()) {
    return it->second.instance;
  }
  return nullptr;
}

} // namespace margelo::nitro::mmkv
