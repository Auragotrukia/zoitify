#include <jni.h>

#ifndef ZOITIFY_ABI_NAME
#define ZOITIFY_ABI_NAME "unknown"
#endif

extern "C" JNIEXPORT jstring JNICALL
Java_app_zoitify_music_playback_NativeInfo_nativeAbi(JNIEnv *env, jobject /* this */) {
    return env->NewStringUTF(ZOITIFY_ABI_NAME);
}
