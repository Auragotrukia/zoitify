cmake_minimum_required(VERSION 3.22.1)
project(zoitify_abi CXX)

# Small real native library. It reports the ABI of the installed APK so the app
# can show which build is running, and it makes the per-ABI APK splits real
# (arm64-v8a, armeabi-v7a, universal) instead of three copies of one file.
add_library(zoitify_abi SHARED abi_tag.cpp)

target_compile_options(zoitify_abi PRIVATE -Os -fvisibility=hidden)
target_link_options(zoitify_abi PRIVATE -Wl,--build-id=none)

if(ANDROID_ABI STREQUAL "arm64-v8a")
  target_compile_definitions(zoitify_abi PRIVATE ZOITIFY_ABI_NAME="arm64-v8a")
elseif(ANDROID_ABI STREQUAL "armeabi-v7a")
  target_compile_definitions(zoitify_abi PRIVATE ZOITIFY_ABI_NAME="armeabi-v7a")
else()
  target_compile_definitions(zoitify_abi PRIVATE ZOITIFY_ABI_NAME="unknown")
endif()
